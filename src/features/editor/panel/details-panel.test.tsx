import { mockIPC } from '@tauri-apps/api/mocks'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type Diagram, events, type KitHit, type Operation } from '@/ipc'
import { fakeLayout } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const KIT: KitHit[] = [
  { key: 'postgresql', name: 'PostgreSQL', category: 'database' },
  { key: 'redis', name: 'Redis', category: 'database' },
]
const DB = { id: 'db', name: 'Main store', subtitle: 'Orders', icon: 'postgresql' }
const API = { id: 'api', name: 'REST API' }
const WEB = { id: 'web', name: 'Web app' }
const SQL = { id: 'sql', from: 'api', to: 'db', label: 'SQL' }
const SERVER = { id: 'server', name: 'Server' }
const CLOUD = { id: 'cloud', name: 'Cloud' }

/** The Rust side: it applies the batches that the panel sends, as the core does. */
let rust: {
  diagram: Diagram
  revision: number
  /** Holds back the next readings of the diagram. */
  slow: Promise<void> | null
  batches: Operation[][]
  undone: number
  refusal: unknown
}

beforeEach(() => {
  fakeLayout()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // jsdom gives no size, and does not know the captured pointer that a list asks about
  for (const [side, size] of [
    ['Width', 1000],
    ['Height', 600],
  ] as const) {
    vi.spyOn(HTMLElement.prototype, `client${side}`, 'get').mockReturnValue(size)
    vi.spyOn(HTMLElement.prototype, `offset${side}`, 'get').mockReturnValue(size)
  }
  HTMLElement.prototype.hasPointerCapture ??= () => false
  rust = { diagram: {}, revision: 1, slow: null, batches: [], undone: 0, refusal: null }
  mockIPC(answer, { shouldMockEvents: true })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Whether the message with this text has Undo. That of the agent takes back all its batches. */
const offersUndo = (message: string) =>
  within(screen.getByText(message).parentElement as HTMLElement).queryByRole('button', {
    name: 'Undo',
  }) !== null

async function change(diagram: Diagram, actor: string) {
  rust.diagram = diagram
  rust.revision += 1
  await events.diagramChanged.emit({
    diagram_id: ID,
    revision: rust.revision,
    actor,
    changed_ids: [],
  })
}

function patched<Item extends { id: string }>(items: Item[] = [], id: string, patch: object) {
  return items.map((item) => (item.id === id ? { ...item, ...patch } : item))
}

function applied(diagram: Diagram, operation: Operation): Diagram {
  const { components, groups, connections } = diagram
  switch (operation.op) {
    case 'update_component':
      return { ...diagram, components: patched(components, operation.target, operation.patch) }
    case 'update_group':
      return { ...diagram, groups: patched(groups, operation.target, operation.patch) }
    case 'update_connection':
      return { ...diagram, connections: patched(connections, operation.target, operation.patch) }
    case 'disconnect':
      return { ...diagram, connections: [] }
    case 'move_to_group':
      return {
        ...diagram,
        components: patched(components, operation.target, { group: operation.group }),
      }
    case 'pin':
    case 'unpin': {
      const pin = operation.op === 'pin' ? operation.position : null
      return { ...diagram, components: patched(components, operation.target, { pin }) }
    }
    case 'set_diagram': {
      const { op: _, ...fields } = operation
      return { ...diagram, ...fields }
    }
    default:
      return diagram
  }
}

async function answer(command: string, args: unknown) {
  if (command === 'get_drawing') return []
  if (command === 'recent_changes') return [{ id: 'batch', actor: 'agent:claude-code', at: 0 }]
  if (command === 'get_diagram') {
    await rust.slow
    return structuredClone({ diagram: rust.diagram, revision: rust.revision, geometry: null })
  }
  if (command === 'search_kit') {
    const typed = (args as { text: string }).text.toLowerCase()
    return KIT.filter(({ name }) => name.toLowerCase().startsWith(typed))
  }
  if (command === 'get_assets') {
    return (args as { keys: string[] }).keys.map((key) => ({
      key,
      light: `data:image/svg+xml,${key}`,
      dark: null,
      background: 'none',
    }))
  }
  if (command === 'undo') rust.undone += 1
  if (command !== 'apply_batch') return null
  if (rust.refusal) throw rust.refusal
  const { operations } = args as { operations: Operation[] }
  rust.batches.push(operations)
  const next = operations.reduce(applied, rust.diagram)
  setTimeout(() => void change(next, 'user'))
  return { revision: rust.revision + 1, created: {}, changed_ids: [] }
}

const node = (name: string) =>
  screen.findByRole('group', { name: (label) => label.split(',')[0] === name })
const details = () => within(screen.getByRole('complementary', { name: 'Details' }))
const text = (name: string) => details().getByRole('textbox', { name })

/** A browser leaves the field first. `userEvent` has no window in its events, which d3 needs on the canvas. */
async function press(name: string, how: 'click' | 'doubleClick' = 'click') {
  const element = await node(name)
  // it is found as soon as it is drawn, just before React Flow listens
  await act(async () => {})
  const { activeElement: active } = document
  if (active instanceof HTMLElement) act(() => active.blur())
  fireEvent.click(element)
  if (how === 'doubleClick') fireEvent.doubleClick(element)
}

const canvas = (isPanelOpen: boolean) => (
  <Views project={PROJECT} isPanelOpen={isPanelOpen} onLeave={() => {}} />
)

/** Opens the diagram, with this item selected. */
async function open(diagram: Diagram, selected?: string) {
  rust.diagram = diagram
  const { rerender } = render(canvas(true))
  if (selected) await press(selected)
  return { closePanel: () => rerender(canvas(false)) }
}

/** The field over the name, on the canvas. The panel has another one. */
const inPlace = () => {
  const inPanel = details().queryByRole('textbox', { name: 'Name' })
  return screen.queryAllByRole('textbox', { name: 'Name' }).find((field) => field !== inPanel)
}

async function choose(field: string, option: string) {
  await userEvent.click(details().getByRole('combobox', { name: field }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

async function type(name: string, value: string) {
  await userEvent.clear(text(name))
  await userEvent.type(text(name), value)
}

/** What a browser sends for each letter, also in the middle of a word. */
function inputOf(field: HTMLElement, value: string, isComposing: boolean) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, value)
  return new InputEvent('input', { bubbles: true, isComposing })
}

const renamed = (name: string): Operation[][] => [
  [{ op: 'update_component', target: 'db', patch: { name } }],
]

it('changes the icon on the canvas, and not the name', async () => {
  await open({ components: [DB] }, 'Main store')

  await userEvent.click(details().getByRole('button', { name: 'Icon' }))
  await userEvent.keyboard('red')
  await screen.findByRole('option', { name: /Redis/ })
  await userEvent.keyboard('{Enter}')

  const component = await node('Main store')
  await waitFor(() =>
    expect(component.querySelector('image')).toHaveAttribute('href', 'data:image/svg+xml,redis'),
  )
  expect(rust.batches).toEqual([
    [{ op: 'update_component', target: 'db', patch: { icon: 'redis' } }],
  ])
  expect(text('Name')).toHaveValue('Main store')
})

it('offers "No icon" first', async () => {
  await open({ components: [DB] }, 'Main store')

  await userEvent.click(details().getByRole('button', { name: 'Icon' }))
  await screen.findByRole('option', { name: /Redis/ })
  expect(screen.getAllByRole('option')[0]).toHaveTextContent('No icon')
  await userEvent.keyboard('{Enter}')

  await waitFor(() =>
    expect(rust.batches).toEqual([
      [{ op: 'update_component', target: 'db', patch: { icon: null } }],
    ]),
  )
})

it('changes no icon when Enter comes for a name that no icon has', async () => {
  await open({ components: [DB] }, 'Main store')

  await userEvent.click(details().getByRole('button', { name: 'Icon' }))
  await userEvent.keyboard('nothing{Enter}')
  await screen.findByText('No icon has this name.', { selector: '[role=status]' })
  await userEvent.keyboard('{Enter}')

  expect(rust.batches).toEqual([])
})

it('saves a text when the person leaves it, as one step', async () => {
  await open({ components: [DB] }, 'Main store')

  await type('Name', 'Orders')
  await userEvent.tab()

  expect(rust.batches).toEqual(renamed('Orders'))
  expect(await node('Orders')).toBeInTheDocument()
})

it('saves with Enter, and not again when the field is left', async () => {
  await open({ components: [DB] }, 'Main store')

  await type('Name', 'Orders{Enter}')
  await userEvent.tab()
  await node('Orders')
  await userEvent.click(text('Name'))
  await userEvent.tab()

  expect(rust.batches).toEqual(renamed('Orders'))
})

it('brings the old value back with Escape, without a step', async () => {
  await open({ components: [DB] }, 'Main store')

  await type('Name', 'Something else{Escape}')
  expect(text('Name')).toHaveValue('Main store')
  await userEvent.tab()

  expect(rust.batches).toEqual([])
})

it('keeps the old name when it is emptied, and removes an emptied subtitle', async () => {
  await open({ components: [DB] }, 'Main store')

  await userEvent.clear(text('Name'))
  await userEvent.tab()
  expect(text('Name')).toHaveValue('Main store')
  await userEvent.clear(text('Subtitle'))
  await userEvent.tab()

  expect(rust.batches).toEqual([
    [{ op: 'update_component', target: 'db', patch: { subtitle: null } }],
  ])
})

it('keeps what is typed when an agent changes the same item, and says it', async () => {
  await open({ components: [DB] }, 'Main store')
  await type('Name', 'My name')

  await change({ components: [{ ...DB, name: 'Agent name' }] }, 'agent:claude-code')

  expect(await details().findByText('Changed meanwhile: Agent name')).toBeInTheDocument()
  expect(text('Name')).toHaveValue('My name')
  // through "Use it", which belongs to the field
  await userEvent.tab()
  expect(rust.batches).toEqual([])
  await userEvent.tab()
  expect(rust.batches).toEqual(renamed('My name'))
})

it('takes the value of the agent with "Use it", without a step', async () => {
  await open({ components: [DB] }, 'Main store')
  await type('Name', 'My name')
  await change({ components: [{ ...DB, name: 'Agent name' }] }, 'agent:claude-code')
  await details().findByText('Changed meanwhile: Agent name')

  await userEvent.click(details().getByRole('button', { name: 'Use it' }))

  expect(text('Name')).toHaveValue('Agent name')
  expect(text('Name')).toHaveFocus()
  await userEvent.tab()
  expect(rust.batches).toEqual([])
})

it('saves the old text when the person writes it again over the change of an agent', async () => {
  await open({ components: [DB] }, 'Main store')
  await userEvent.type(text('Name'), '!')
  await change({ components: [{ ...DB, name: 'Agent name' }] }, 'agent:claude-code')
  await details().findByText('Changed meanwhile: Agent name')

  await userEvent.type(text('Name'), '{Backspace}{Enter}')

  expect(rust.batches).toEqual(renamed('Main store'))
})

it('shows the value of an agent when nothing was typed', async () => {
  await open({ components: [DB] }, 'Main store')
  await userEvent.click(text('Name'))

  await change({ components: [{ ...DB, name: 'Agent name' }] }, 'agent:claude-code')

  await waitFor(() => expect(text('Name')).toHaveValue('Agent name'))
  expect(details().queryByText(/meanwhile/)).not.toBeInTheDocument()
})

it('does not show an old draft again after an undo', async () => {
  await open({ components: [DB] }, 'Main store')
  await type('Name', 'Orders{Enter}')
  await node('Orders')

  await change({ components: [DB] }, 'user')

  await node('Main store')
  expect(text('Name')).toHaveValue('Main store')
})

it('saves a draft before another item is selected', async () => {
  await open({ components: [DB, API] }, 'Main store')
  await type('Name', 'Orders')

  await press('REST API')

  expect(rust.batches).toEqual(renamed('Orders'))
  expect(text('Name')).toHaveValue('REST API')
})

it('saves a draft when its field goes away without a blur', async () => {
  const { closePanel } = await open({ components: [DB] }, 'Main store')
  await type('Name', 'Orders')

  closePanel()

  expect(rust.batches).toEqual(renamed('Orders'))
})

it('says who deleted the item that was being edited, and offers to undo', async () => {
  await open({ components: [DB, API] }, 'Main store')
  await type('Name', 'Orders')

  await change({ components: [API] }, 'agent:claude-code')

  expect(await screen.findByText('Deleted by Claude Code.')).toBeInTheDocument()
  expect(details().getByRole('heading', { name: 'Diagram' })).toBeInTheDocument()
  expect(rust.batches).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(rust.undone).toBe(1))
  expect(screen.queryByText('Deleted by Claude Code.')).not.toBeInTheDocument()
})

it('does not offer to undo a deletion when something else changed since', async () => {
  await open({ components: [DB, API] }, 'Main store')
  await change({ components: [API] }, 'agent:claude-code')
  await screen.findByText('Deleted by Claude Code.')

  await change({ components: [API, WEB] }, 'agent:claude-code')

  await node('Web app')
  expect(screen.getByText('Deleted by Claude Code.')).toBeInTheDocument()
  expect(offersUndo('Deleted by Claude Code.')).toBe(false)
})

it('does not offer to undo a deletion that was read together with a later change', async () => {
  await open({ components: [DB, API] }, 'Main store')
  let answerNow = () => {}
  rust.slow = new Promise((resolve) => {
    answerNow = resolve
  })

  await change({ components: [API] }, 'agent:claude-code')
  await change({ components: [API, WEB] }, 'agent:claude-code')
  answerNow()

  expect(await screen.findByText('Deleted by Claude Code.')).toBeInTheDocument()
  expect(offersUndo('Deleted by Claude Code.')).toBe(false)
})

it('gives the focus to the canvas when the field that had it leaves', async () => {
  await open({ components: [DB, API] }, 'Main store')
  await userEvent.click(text('Name'))

  await change({ components: [API] }, 'agent:claude-code')
  await screen.findByText('Deleted by Claude Code.')

  await waitFor(() => expect(document.body).not.toHaveFocus())
})

it('leaves Enter and a long word to an input method until the word ends', async () => {
  await open({ components: [{ ...DB, name: 'x'.repeat(79) }] }, 'x'.repeat(79))
  const field = text('Name')

  fireEvent.compositionStart(field)
  const long = `${'x'.repeat(79)}abc`
  fireEvent(field, inputOf(field, long, true))
  fireEvent.keyDown(field, { key: 'Enter', keyCode: 229 })
  expect(field).toHaveValue(long)
  expect(rust.batches).toEqual([])

  fireEvent.compositionEnd(field)
  expect(field).toHaveValue(`${'x'.repeat(79)}a`)
})

it('pastes several lines as one, cut at the limit, with its count', async () => {
  await open({ components: [DB] }, 'Main store')

  await userEvent.click(text('Note'))
  await userEvent.paste(`one\ntwo ${'x'.repeat(600)}`)

  expect(text('Note')).toHaveValue(`one two ${'x'.repeat(492)}`)
  expect(text('Note')).toHaveAccessibleDescription('500/500')
})

it('shows the count near the limit only', async () => {
  await open({ components: [DB] }, 'Main store')

  await type('Name', 'x'.repeat(63))
  expect(text('Name')).toHaveAccessibleDescription('')
  await userEvent.type(text('Name'), 'x')

  expect(text('Name')).toHaveAccessibleDescription('64/80')
})

it('says why a change was refused, and keeps what was typed', async () => {
  await open({ components: [DB] }, 'Main store')
  rust.refusal = { code: 'DISK_FULL', message: 'the disk is full', problems: [] }

  await type('Name', 'Orders{Enter}')

  expect(await screen.findByText('Not saved: the disk is full')).toBeInTheDocument()
  expect(text('Name')).toHaveValue('Orders')
  rust.refusal = null
  await userEvent.type(text('Name'), '{Enter}')
  expect(await node('Orders')).toBeInTheDocument()
})

it('changes the form, and asks for an icon before an illustration without one', async () => {
  await open({ components: [API] }, 'REST API')

  await userEvent.click(details().getByRole('radio', { name: 'Icon' }))
  await waitFor(() => expect(details().getByRole('radio', { name: 'Icon' })).toBeChecked())
  await userEvent.click(details().getByRole('radio', { name: 'Illustration' }))
  await userEvent.keyboard('postg')
  await screen.findByRole('option', { name: /PostgreSQL/ })
  await userEvent.keyboard('{Enter}')

  await waitFor(() => expect(rust.batches).toHaveLength(2))
  const both = { form: 'illustration', icon: 'postgresql' }
  expect(rust.batches).toEqual([
    [{ op: 'update_component', target: 'api', patch: { form: 'icon' } }],
    [{ op: 'update_component', target: 'api', patch: both }],
  ])
})

it('keeps the form when no icon is chosen for the illustration', async () => {
  await open({ components: [API] }, 'REST API')

  await userEvent.click(details().getByRole('radio', { name: 'Illustration' }))
  await screen.findByRole('option', { name: 'No icon' })
  await userEvent.keyboard('{Escape}')

  expect(rust.batches).toEqual([])
  expect(details().getByRole('radio', { name: 'Card' })).toBeChecked()
})

it('moves a component to a group and out of it', async () => {
  await open({ components: [DB], groups: [CLOUD, { ...SERVER, group: 'cloud' }] }, 'Main store')

  await choose('Group', 'Cloud / Server')
  await waitFor(() =>
    expect(details().getByRole('combobox', { name: 'Group' })).toHaveTextContent('Cloud / Server'),
  )
  await choose('Group', 'No group')

  await waitFor(() => expect(rust.batches).toHaveLength(2))
  expect(rust.batches).toEqual([
    [{ op: 'move_to_group', target: 'db', group: 'server' }],
    [{ op: 'move_to_group', target: 'db', group: null }],
  ])
})

it('keeps a component in place, and gives it back to the layout', async () => {
  await open({ components: [DB] }, 'Main store')

  await userEvent.click(details().getByRole('switch', { name: 'Keep in place' }))
  await waitFor(() =>
    expect(details().getByRole('switch', { name: 'Keep in place' })).toBeChecked(),
  )
  await userEvent.click(details().getByRole('switch', { name: 'Keep in place' }))

  await waitFor(() => expect(rust.batches).toHaveLength(2))
  expect(rust.batches).toEqual([
    [{ op: 'pin', target: 'db', position: { x: 0, y: 0 } }],
    [{ op: 'unpin', target: 'db' }],
  ])
})

it('lists the connections, and a click selects one to change it', async () => {
  await open({ components: [API, DB], connections: [SQL] }, 'Main store')

  await userEvent.click(details().getByRole('button', { name: 'From REST API SQL' }))

  expect(details().getByRole('heading', { name: 'REST API to Main store' })).toBeInTheDocument()
  expect(screen.getByRole('complementary', { name: 'Details' })).toHaveFocus()
  expect(
    screen.getByRole('img', { name: 'REST API to Main store: SQL, selected' }),
  ).toBeInTheDocument()
  await type('Label', 'Queries{Enter}')
  await choose('Kind', 'Async')
  await waitFor(() => expect(rust.batches).toHaveLength(2))
  expect(rust.batches).toEqual([
    [{ op: 'update_connection', target: 'sql', patch: { label: 'Queries' } }],
    [{ op: 'update_connection', target: 'sql', patch: { kind: 'async' } }],
  ])
})

it('selects an arrow that is clicked, then a component in its place', async () => {
  await open({ components: [API, DB], connections: [SQL] }, 'Main store')

  fireEvent.click(screen.getByRole('img', { name: 'REST API to Main store: SQL' }))
  expect(text('Label')).toHaveValue('SQL')

  await press('REST API')
  expect(text('Name')).toHaveValue('REST API')
})

it('changes the name, icon, colour and direction of a group', async () => {
  await open({ components: [DB], groups: [SERVER] }, 'Server')
  expect(details().getByRole('heading', { name: 'Group' })).toBeInTheDocument()

  await type('Name', 'Backend{Enter}')
  await userEvent.click(details().getByRole('button', { name: 'Icon' }))
  await userEvent.keyboard('red')
  await screen.findByRole('option', { name: /Redis/ })
  await userEvent.keyboard('{Enter}')
  await userEvent.click(details().getByRole('radio', { name: 'Green' }))
  await waitFor(() => expect(details().getByText('Green')).toBeInTheDocument())
  await choose('Direction', 'Top to bottom')
  await waitFor(() =>
    expect(details().getByRole('combobox', { name: 'Direction' })).toHaveTextContent('Top to'),
  )
  await choose('Direction', 'Same as the diagram')

  await waitFor(() => expect(rust.batches).toHaveLength(5))
  const patches = [
    { name: 'Backend' },
    { icon: 'redis' },
    { color: 'green' },
    { direction: 'TB' },
    { direction: null },
  ]
  expect(rust.batches).toEqual(
    patches.map((patch) => [{ op: 'update_group', target: 'server', patch }]),
  )
})

it('gives a group a ready style in one step', async () => {
  await open({ components: [DB], groups: [SERVER] }, 'Server')

  await choose('Style', 'Trust boundary')

  const patch = { icon: 'lucide:shield', color: 'red', border: 'dashed' }
  await waitFor(() =>
    expect(rust.batches).toEqual([[{ op: 'update_group', target: 'server', patch }]]),
  )
  await waitFor(() =>
    expect(details().getByRole('combobox', { name: 'Style' })).toHaveTextContent('Trust boundary'),
  )
})

it('changes the diagram when nothing is selected', async () => {
  await open({ components: [DB] })
  await node('Main store')

  await type('Title', 'Payments{Enter}')
  await choose('Direction', 'Top to bottom')
  await userEvent.click(details().getByRole('switch', { name: 'Legend' }))

  await waitFor(() => expect(rust.batches).toHaveLength(3))
  expect(rust.batches).toEqual([
    [{ op: 'set_diagram', title: 'Payments' }],
    [{ op: 'set_diagram', direction: 'TB' }],
    [{ op: 'set_diagram', show_legend: true }],
  ])
})

it('reverses a connection and deletes it with the keyboard alone', async () => {
  await open({ components: [API, DB], connections: [SQL] }, 'Main store')
  details()
    .getByRole('button', { name: /From REST API/ })
    .focus()
  await userEvent.keyboard('{Enter}')

  while (document.activeElement?.textContent !== 'Reverse direction') await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  expect(
    await details().findByRole('heading', { name: 'Main store to REST API' }),
  ).toBeInTheDocument()
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')

  await waitFor(() => expect(rust.batches).toHaveLength(2))
  expect(rust.batches).toEqual([
    // the id and the label stay
    [{ op: 'update_connection', target: 'sql', patch: { from: 'db', to: 'api' } }],
    [{ op: 'disconnect', target: 'sql' }],
  ])
  expect(await details().findByRole('heading', { name: 'Diagram' })).toBeInTheDocument()
  expect(screen.getByRole('complementary', { name: 'Details' })).toHaveFocus()
})

it('shows "Mixed" for several items that differ, and changes only what is chosen', async () => {
  const icon = { ...DB, form: 'icon' as const }
  await open({ components: [icon, { ...API, group: 'server' }], groups: [SERVER] })
  await press('Main store')
  // React Flow listens to the key itself
  fireEvent.keyDown(document, { key: 'Shift' })
  await press('REST API')
  fireEvent.keyUp(document, { key: 'Shift' })

  expect(await details().findByRole('heading', { name: '2 items' })).toBeInTheDocument()
  expect(details().getAllByText('Mixed')).toHaveLength(2)
  for (const form of details().getAllByRole('radio')) expect(form).not.toBeChecked()
  expect(details().queryByRole('textbox')).not.toBeInTheDocument()
  expect(rust.batches).toEqual([])

  await userEvent.click(details().getByRole('radio', { name: 'Icon' }))
  await choose('Group', 'Server')

  await waitFor(() => expect(rust.batches).toHaveLength(2))
  expect(rust.batches).toEqual([
    [{ op: 'update_component', target: 'api', patch: { form: 'icon' } }],
    [{ op: 'move_to_group', target: 'db', group: 'server' }],
  ])
})

it('renames in place with a double click', async () => {
  await open({ components: [DB] })

  await press('Main store', 'doubleClick')
  expect(inPlace()).toHaveFocus()
  await userEvent.keyboard('Orders{Enter}')

  expect(await node('Orders')).toBeInTheDocument()
  expect(inPlace()).toBeUndefined()
  expect(rust.batches).toEqual(renamed('Orders'))
})

it('keeps the name when the rename in place ends with Escape', async () => {
  await open({ components: [DB] })

  await press('Main store', 'doubleClick')
  await userEvent.keyboard('Orders{Escape}')

  expect(inPlace()).toBeUndefined()
  expect(text('Name')).toHaveValue('Main store')
  expect(rust.batches).toEqual([])
})

it('renames a group in place', async () => {
  await open({ components: [DB], groups: [SERVER] })

  await press('Server', 'doubleClick')
  await userEvent.keyboard('Backend{Enter}')

  await waitFor(() =>
    expect(rust.batches).toEqual([
      [{ op: 'update_group', target: 'server', patch: { name: 'Backend' } }],
    ]),
  )
})

it('says on the canvas too that an agent changed the name that is being typed', async () => {
  await open({ components: [DB] })
  await press('Main store', 'doubleClick')
  await userEvent.keyboard('Orders')

  await change({ components: [{ ...DB, name: 'Agent name' }] }, 'agent:claude-code')

  expect(await screen.findByText('Changed meanwhile: Agent name')).toBeInTheDocument()
  expect(inPlace()).toHaveValue('Orders')
})

it('stays open in place when the new name is refused', async () => {
  await open({ components: [DB] })
  await press('Main store', 'doubleClick')
  rust.refusal = { code: 'DISK_FULL', message: 'the disk is full', problems: [] }

  await userEvent.keyboard('Orders{Enter}')

  expect(await screen.findByText('Not saved: the disk is full')).toBeInTheDocument()
  expect(inPlace()).toHaveValue('Orders')
})

it('does not open the rename again when a deleted item comes back', async () => {
  await open({ components: [DB, API] })
  await press('Main store', 'doubleClick')
  await change({ components: [API] }, 'agent:claude-code')
  await screen.findByText('Deleted by Claude Code.')

  await change({ components: [DB, API] }, 'user')

  await node('Main store')
  expect(text('Name')).toHaveValue('Main store')
  expect(inPlace()).toBeUndefined()
})
