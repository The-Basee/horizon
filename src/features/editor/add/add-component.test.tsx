import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useImportStore } from '@/features/kit'
import { type Diagram, events, type KitHit, type Operation } from '@/ipc'
import { fakeLayout } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'
import { readText } from './operations'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const KIT: KitHit[] = [
  { key: 'postgresql', name: 'PostgreSQL', category: 'database' },
  { key: 'redis', name: 'Redis', category: 'database' },
  { key: 'react', name: 'React', category: 'framework' },
  { key: 'claude', name: 'Claude', category: 'ai' },
]
const API = { id: 'api', name: 'API' }
const WEB = { id: 'web', name: 'Web' }

/** The Rust side: its diagram, the batches it got, and what holds back or refuses an answer. */
let rust: {
  diagram: Diagram
  revision: number
  batches: Operation[][]
  searches: string[]
  /** Waits before it answers this text. */
  slow: Record<string, Promise<void>>
  kitError: unknown
  batchError: unknown
}

beforeEach(() => {
  fakeLayout()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // jsdom gives no size
  for (const [side, size] of [
    ['Width', 1000],
    ['Height', 600],
  ] as const) {
    vi.spyOn(HTMLElement.prototype, `client${side}`, 'get').mockReturnValue(size)
    vi.spyOn(HTMLElement.prototype, `offset${side}`, 'get').mockReturnValue(size)
  }
  rust = {
    diagram: {},
    revision: 0,
    batches: [],
    searches: [],
    slow: {},
    kitError: null,
    batchError: null,
  }
  mockIPC(answer, { shouldMockEvents: true })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function answer(command: string, args: unknown) {
  if (command === 'get_drawing') return []
  if (command === 'get_diagram') {
    return structuredClone({ diagram: rust.diagram, revision: rust.revision, geometry: null })
  }
  if (command === 'search_kit') {
    const { text } = args as { text: string }
    rust.searches.push(text)
    await rust.slow[text]
    if (rust.kitError) throw rust.kitError
    const typed = text.toLowerCase()
    return typed ? KIT.filter(({ name }) => name.toLowerCase().startsWith(typed)) : []
  }
  if (command === 'get_assets') {
    const { keys } = args as { keys: string[] }
    return keys.map((key) => ({
      key,
      light: `data:image/svg+xml,${key}`,
      dark: null,
      background: 'none',
    }))
  }
  if (command !== 'apply_batch') return null
  if (rust.batchError) throw rust.batchError
  const { operations } = args as { operations: Operation[] }
  rust.batches.push(operations)
  rust.revision += 1
  const id = `new-${rust.revision}`
  const { components = [], connections = [] } = rust.diagram
  for (const operation of operations) {
    if (operation.op === 'add_component') {
      const { name, icon, group } = operation
      rust.diagram = { ...rust.diagram, components: [...components, { id, name, icon, group }] }
    } else if (operation.op === 'connect') {
      const connection = { id: `to-${id}`, from: operation.from, to: id }
      rust.diagram = { ...rust.diagram, connections: [...connections, connection] }
    }
  }
  const change = { diagram_id: ID, revision: rust.revision, actor: 'user', changed_ids: [id] }
  setTimeout(() => events.diagramChanged.emit(change))
  return { revision: rust.revision, created: { new: id }, changed_ids: [id] }
}

async function open(diagram: Diagram = {}) {
  rust.diagram = diagram
  render(<Views project={PROJECT} isPanelOpen={false} onLeave={() => {}} />)
  const [first] = diagram.components ?? []
  if (first) await screen.findByRole('group', { name: first.name })
  else await screen.findByRole('heading', { name: 'Start with a component' })
}

const box = () => screen.queryByRole<HTMLInputElement>('combobox', { name: 'Add a component' })
async function option(name: string | RegExp) {
  // on a busy computer, the results of the first letters come before those of the whole word
  await waitFor(() => {
    const typed = box()?.value
    if (typed) expect(rust.searches.at(-1)).toBe(readText(typed).name)
  })
  return screen.findByRole('option', { name })
}
const node = (name: string) =>
  screen.findByRole('group', { name: (label) => label.replace(', selected', '') === name })
const isSelected = async (name: string) =>
  (await node(name)).getAttribute('aria-label') === `${name}, selected`
/** The line that a screen reader says while the focus stays in the text field. */
const announced = () =>
  document.getElementById(box()?.getAttribute('aria-activedescendant') ?? '')?.textContent

it('places and selects a PostgreSQL component with A, postg, Enter', async () => {
  await open()

  await userEvent.keyboard('a')
  await userEvent.keyboard('postg')
  await option(/PostgreSQL/)
  await userEvent.keyboard('{Enter}')

  await waitFor(async () => expect(await isSelected('PostgreSQL')).toBe(true))
  expect(rust.batches).toMatchObject([
    [{ op: 'add_component', name: 'PostgreSQL', icon: 'postgresql' }],
  ])
  expect(box()).not.toBeInTheDocument()
})

it('adds Redis and connects it from the selected API, with the keyboard alone', async () => {
  await open({ components: [WEB, API] })
  await userEvent.tab()
  while (document.activeElement !== (await node('API'))) await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  expect(await isSelected('API')).toBe(true)

  await userEvent.keyboard('aredis')
  await option(/Redis/)
  await userEvent.keyboard('{Shift>}{Enter}{/Shift}')

  expect(await screen.findByRole('img', { name: 'API to Redis' })).toBeInTheDocument()
  expect(rust.batches).toHaveLength(1)
  expect(await isSelected('Redis')).toBe(true)
  expect(await isSelected('API')).toBe(false)
})

it('connects from each selected item', async () => {
  await open({ components: [WEB, API] })
  const user = userEvent.setup()
  // `fireEvent`: d3 needs more of a real mouse than jsdom gives
  fireEvent.click(await node('Web'))
  await user.keyboard('{Shift>}')
  fireEvent.click(await node('API'))
  await user.keyboard('{/Shift}')

  await user.keyboard('/redis')
  await option(/Redis/)
  await user.keyboard('{Shift>}{Enter}{/Shift}')

  await waitFor(() => expect(rust.batches).toHaveLength(1))
  expect(rust.batches[0]?.slice(1)).toEqual([
    { op: 'connect', from: 'web', to: 'new' },
    { op: 'connect', from: 'api', to: 'new' },
  ])
})

it('joins the group of the selected item', async () => {
  await open({
    groups: [{ id: 'server', name: 'Server' }],
    components: [{ ...API, group: 'server' }],
  })
  fireEvent.click(await node('API'))

  await userEvent.keyboard('aredis')
  await option(/Redis/)
  await userEvent.keyboard('{Enter}')

  await waitFor(() => expect(rust.batches).toMatchObject([[{ group: 'server' }]]))
})

it('keeps a name that does not exist, as a generic component', async () => {
  await open()

  await userEvent.keyboard('aLedger X | our own')
  expect(await screen.findByText('No icon has this name.')).toBeInTheDocument()
  expect(
    screen.getByText('No icon has this name. Enter adds "Ledger X" as a generic component.'),
  ).toHaveAttribute('role', 'status')
  await userEvent.keyboard('{Enter}')

  expect(await node('Ledger X')).toBeInTheDocument()
  expect(rust.batches).toMatchObject([[{ name: 'Ledger X', subtitle: 'our own' }]])
  expect(rust.batches[0]?.[0]).not.toHaveProperty('icon', expect.anything())
})

it('opens the images of the project when no icon has the name', async () => {
  useImportStore.setState(useImportStore.getInitialState(), true)
  await open()
  await userEvent.keyboard('aLedger X')

  await userEvent.click(await option(/Import an icon/))

  expect(useImportStore.getState().openId).toBe(ID)
  expect(screen.queryByRole('dialog', { name: 'Add a component' })).not.toBeInTheDocument()
})

it('offers the generic component last, reached with the arrows', async () => {
  await open()
  await userEvent.keyboard('are')
  await option(/React/)

  const names = within(screen.getByRole('listbox')).getAllByRole('option')
  expect(names.map(({ textContent }) => textContent)).toEqual([
    'RedisDatabase↵',
    'ReactFramework↵',
    'Add "re" as a generic component↵',
  ])
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')

  expect(await node('re')).toBeInTheDocument()
})

it('keeps the chosen line while a subtitle is typed', async () => {
  await open()
  await userEvent.keyboard('are')
  await option(/React/)
  await userEvent.keyboard('{ArrowDown} | our site{Enter}')

  expect(await node('React')).toBeInTheDocument()
  expect(rust.batches).toMatchObject([[{ name: 'React', subtitle: 'our site' }]])
})

it('leaves Enter to an input method that ends a word', async () => {
  await open()
  await userEvent.keyboard('aredis')
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter', keyCode: 229 })
  await option(/Redis/)

  expect(rust.batches).toEqual([])
  expect(box()).toHaveValue('redis')
})

it('forgets a selected item that was removed', async () => {
  await open({ components: [WEB, API] })
  fireEvent.click(await node('Web'))
  const change = async (diagram: Diagram) => {
    rust.diagram = diagram
    rust.revision += 1
    const { revision } = rust
    await events.diagramChanged.emit({ diagram_id: ID, revision, actor: 'user', changed_ids: [] })
  }
  await change({ components: [API] })
  await waitFor(() => expect(screen.queryByRole('group', { name: /Web/ })).not.toBeInTheDocument())
  fireEvent.click(await node('API'))
  await change({ components: [WEB, API] })

  expect(await isSelected('Web')).toBe(false)
  expect(await isSelected('API')).toBe(true)
})

it('shows the picture of each result', async () => {
  await open()
  await userEvent.keyboard('aredis')

  const redis = await option(/Redis/)
  await waitFor(() =>
    expect(redis.querySelector('img')).toHaveAttribute('src', 'data:image/svg+xml,redis'),
  )
})

it('tells a screen reader how many results there are, and the chosen one', async () => {
  await open()
  await userEvent.keyboard('are')
  await option(/React/)

  expect(box()).toHaveFocus()
  expect(screen.getByText('2 icons. Enter adds Redis.')).toHaveAttribute('role', 'status')
  await userEvent.keyboard('{ArrowDown}')
  await waitFor(() => expect(announced()).toContain('React'))
  // the first again, for the results of another text
  await userEvent.keyboard('{Backspace}')
  await waitFor(() => expect(rust.searches).toContain('r'))
  await waitFor(async () => expect(await option(/Redis/)).toHaveAttribute('aria-selected', 'true'))
})

it('waits for the results of this text when Enter comes before them', async () => {
  await open()
  await userEvent.keyboard('are')
  await option(/React/)
  let release = () => {}
  rust.slow.rea = new Promise((resolve) => {
    release = resolve
  })

  await userEvent.keyboard('a{Enter}')
  expect(rust.batches).toEqual([])
  release()

  expect(await node('React')).toBeInTheDocument()
  expect(rust.batches).toHaveLength(1)
})

it('adds nothing when the box is closed before the results arrive', async () => {
  await open()
  let release = () => {}
  rust.slow.redis = new Promise((resolve) => {
    release = resolve
  })
  await userEvent.keyboard('aredis{Enter}{Escape}')
  await waitFor(() => expect(box()).not.toBeInTheDocument())

  release()
  await new Promise((resolve) => setTimeout(resolve))

  expect(rust.batches).toEqual([])
})

it('never replaces the results with those of an older text', async () => {
  await open()
  let release = () => {}
  rust.slow.r = new Promise((resolve) => {
    release = resolve
  })
  await userEvent.keyboard('ar')
  await waitFor(() => expect(rust.searches).toContain('r'))
  await userEvent.keyboard('ea')
  await option(/React/)

  release()
  await new Promise((resolve) => setTimeout(resolve))

  expect(screen.queryByRole('option', { name: /Redis/ })).not.toBeInTheDocument()
})

it('stays open with Ctrl+Enter, to add several', async () => {
  await open()
  await userEvent.keyboard('aredis')
  await option(/Redis/)
  await userEvent.keyboard('{Control>}{Enter}{/Control}')

  await waitFor(() => expect(box()).toHaveValue(''))
  expect(await node('Redis')).toBeInTheDocument()
  await userEvent.keyboard('react')
  await option(/React/)
  await userEvent.keyboard('{Enter}')

  expect(await node('React')).toBeInTheDocument()
  expect(box()).not.toBeInTheDocument()
})

it('adds the line that is clicked', async () => {
  await open()
  await userEvent.click(screen.getByRole('button', { name: 'Add' }))
  await userEvent.keyboard('re')
  await userEvent.click(await option(/React/))

  expect(await node('React')).toBeInTheDocument()
})

it('adds one component with a double click', async () => {
  await open()
  await userEvent.keyboard('aredis')

  const redis = await option(/Redis/)
  // both before Rust answers
  fireEvent.click(redis)
  fireEvent.click(redis)

  expect(await node('Redis')).toBeInTheDocument()
  expect(rust.batches).toHaveLength(1)
})

it('closes with Escape and gives the focus back to the canvas', async () => {
  await open({ components: [API] })
  await userEvent.click(screen.getByRole('button', { name: 'Add a component' }))
  expect(box()).toHaveFocus()

  await userEvent.keyboard('{Escape}')

  await waitFor(() => expect(box()).not.toBeInTheDocument())
  await waitFor(() => expect(document.body).not.toHaveFocus())
  expect(document.activeElement).toContainElement(await node('API'))
  await userEvent.keyboard('A')
  expect(box()).toBeInTheDocument()
})

it('opens with the character "/", which needs Shift on a French keyboard', async () => {
  await open()
  fireEvent.keyDown(document.body, { key: '/', code: 'Period', shiftKey: true })

  expect(box()).toHaveFocus()
  expect(box()).toHaveValue('')
})

it('does nothing while the person types in a text field, or with Ctrl', async () => {
  render(<input aria-label="Name" />)
  await open({ components: [API] })

  await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'a/')
  expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('a/')
  await userEvent.click(document.body)
  await userEvent.keyboard('{Control>}a{/Control}')

  expect(box()).not.toBeInTheDocument()
})

it('says why nothing was added, and keeps what was typed', async () => {
  rust.batchError = {
    code: 'REFUSED',
    message: 'nothing was changed',
    problems: [{ code: 'TOO_LONG', message: 'the name is too long', suggestions: [] }],
  }
  await open()
  await userEvent.keyboard('aredis')
  await option(/Redis/)
  await userEvent.keyboard('{Enter}')

  expect(await screen.findByRole('alert')).toHaveTextContent('the name is too long')
  expect(box()).toHaveValue('redis')
})

it('still adds a generic component when the icons cannot be read', async () => {
  rust.kitError = { code: 'INTERNAL', message: 'the icons cannot be read', problems: [] }
  await open()
  await userEvent.keyboard('aredis{Enter}')

  // not at once: the person asked for Redis
  expect(await screen.findByRole('alert')).toHaveTextContent('the icons cannot be read')
  expect(rust.batches).toEqual([])
  await userEvent.keyboard('{Enter}')

  expect(await node('redis')).toBeInTheDocument()
})

it('brings a new component that is out of view into it', async () => {
  await open({ components: [API] })
  const view = () => document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform
  await userEvent.keyboard('{Shift>}{ArrowLeft>8/}{/Shift}')
  await waitFor(() => expect(view()).toBe('translate(990px, 270px) scale(1)'))

  await userEvent.keyboard('aredis')
  await option(/Redis/)
  await userEvent.keyboard('{Enter}')

  // at 300 in the diagram, 184 wide, and 48 from the right edge
  await waitFor(() => expect(view()).toBe('translate(468px, 270px) scale(1)'))
})
