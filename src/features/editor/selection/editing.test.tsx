import { mockIPC } from '@tauri-apps/api/mocks'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { closeMermaid, useMermaidStore } from '@/features/import-mermaid'
import { type Copied, type Diagram, events, type Mark, type Operation } from '@/ipc'
import { useAssetStore } from '@/stores/asset-store'
import { useKitStore } from '@/stores/kit-store'
import { fakeLayout } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { selectMarks, useToolStore } from '../draw/tool-store'
import { Views } from '../views/views'
import { useCopiedStore } from './copied-store'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const OTHER = '01931b9e-7c1a-7000-8000-000000000002'
const TYPE = 'application/x-horizon+json'
const DIAGRAM: Diagram = {
  components: [
    { id: 'web', name: 'Web app', icon: 'project:logo' },
    { id: 'api', name: 'REST API', group: 'server', icon: 'nodejs', pin: { x: 5, y: 5 } },
    { id: 'db', name: 'Orders' },
  ],
  groups: [{ id: 'server', name: 'Server' }],
  connections: [
    { id: 'https', from: 'web', to: 'api', label: 'HTTPS' },
    { id: 'sql', from: 'api', to: 'db' },
  ],
}
const NOTE: Mark = {
  id: 'note',
  color: 'slate',
  shape: { type: 'text', at: { x: 0, y: 400 }, text: 'later' },
}

type Step = { diagram: Diagram; actor: string; at: number; count: number }
let rust: {
  steps: Step[]
  undone: Step[]
  batches: Operation[][]
  marks: Mark[]
  revision: number
  copiedError: unknown
}
const now = () => rust.steps.at(-1)?.diagram ?? {}

async function changed(actor = 'user') {
  rust.revision += 1
  const { revision } = rust
  await events.diagramChanged.emit({ diagram_id: ID, revision, actor, changed_ids: [] })
  return revision
}
function change(next: Diagram, actor: string, count: number) {
  rust.steps.push({ diagram: next, actor, at: Date.now(), count })
  return changed(actor)
}

function apply(diagram: Diagram, operation: Operation): Diagram {
  const { components = [], groups = [], connections = [] } = diagram
  const without = <Item extends { id: string }>(items: Item[], id: string) =>
    items.filter((item) => item.id !== id)
  switch (operation.op) {
    case 'add_component': {
      const { op: _, ref, ...rest } = operation
      return { ...diagram, components: [...components, { ...rest, id: `new-${ref}` } as never] }
    }
    case 'add_group': {
      const { op: _, ref, ...rest } = operation
      return { ...diagram, groups: [...groups, { ...rest, id: `new-${ref}` } as never] }
    }
    case 'connect': {
      const { from, to } = operation
      const id = `${from}-${to}`
      const link = { id, from: `new-${from}`, to: `new-${to}` }
      return { ...diagram, connections: [...connections, link] }
    }
    case 'remove_component':
      return {
        ...diagram,
        components: without(components, operation.target),
        connections: connections.filter(
          ({ from, to }) => from !== operation.target && to !== operation.target,
        ),
      }
    case 'remove_group':
      return { ...diagram, groups: without(groups, operation.target) }
    case 'disconnect':
      return { ...diagram, connections: without(connections, operation.target) }
    default:
      return diagram
  }
}

async function step(from: Step[], to: Step[]) {
  const last = from.pop()
  if (!last) return null
  to.push(last)
  const { actor, count, at } = last
  return {
    revision: await changed(),
    changed_ids: Array.from({ length: count }, (_, index) => `${index}`),
    change: { id: 'batch', text: 'Deleted Orders', actor, at },
  }
}

beforeEach(() => {
  fakeLayout()
  useToolStore.setState(useToolStore.getInitialState())
  useCopiedStore.setState({ copied: null })
  useAssetStore.setState({ assets: {} })
  closeMermaid()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // jsdom gives no size
  for (const [side, size] of [
    ['Width', 1000],
    ['Height', 600],
  ] as const) {
    vi.spyOn(HTMLElement.prototype, `client${side}`, 'get').mockReturnValue(size)
    vi.spyOn(HTMLElement.prototype, `offset${side}`, 'get').mockReturnValue(size)
  }
  const first = { diagram: DIAGRAM, actor: 'user', at: 0, count: 0 }
  rust = { steps: [first], undone: [], batches: [], marks: [], revision: 1, copiedError: null }
  mockIPC(
    async (command, args) => {
      switch (command) {
        case 'get_diagram':
          return { diagram: now(), revision: rust.revision, geometry: null }
        case 'get_drawing':
          return structuredClone(rust.marks)
        case 'save_drawing':
          rust.marks = (args as { marks: Mark[] }).marks
          return null
        case 'recent_changes':
          return rust.steps
            .slice(1)
            .slice(-1)
            .map(({ actor, at }) => ({ id: 'batch', text: '', actor, at }))
        case 'undo':
          return rust.steps.length > 1 ? step(rust.steps, rust.undone) : null
        case 'redo':
          return step(rust.undone, rust.steps)
        case 'get_assets':
          return (args as { keys: string[] }).keys
            .filter((key) => key.startsWith('project:'))
            .map((key) => ({ key, light: 'data:,light', dark: null, background: 'none' }))
        case 'read_copied': {
          if (rust.copiedError) throw rust.copiedError
          const { projectId, text } = args as { projectId: string; text: string }
          const copied = JSON.parse(text) as Copied
          const moved = (icon?: string | null) =>
            projectId === OTHER && icon === 'project:logo' ? 'project:its-copy' : icon
          return {
            ...copied,
            assets: [],
            components: copied.components.map(({ pin: _, icon, ...rest }) => ({
              ...rest,
              icon: moved(icon),
            })),
          }
        }
        case 'apply_batch': {
          const { operations } = args as { operations: Operation[] }
          rust.batches.push(operations)
          rust.undone = []
          const refs = operations.flatMap((one) => ('ref' in one && one.ref ? [one.ref] : []))
          const revision = await change(operations.reduce(apply, now()), 'user', operations.length)
          const created = Object.fromEntries(refs.map((ref) => [ref, `new-${ref}`]))
          return { revision, created, changed_ids: [] }
        }
        default:
          return command === 'search_kit' || command === 'match_icons' ? [] : null
      }
    },
    { shouldMockEvents: true },
  )
  useKitStore.setState({
    list: {
      packs: [],
      icons: [
        {
          key: 'project:logo',
          name: 'Our logo',
          category: null,
          pack: null,
          source: null,
          licence: null,
          terms_url: null,
          aliases: ['brand'],
        },
      ],
    },
  })
})

afterEach(() => {
  Reflect.deleteProperty(document, 'execCommand')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open(id = ID) {
  render(
    <Views
      project={fakeProject({ id, diagram_id: ID })}
      isPanelOpen={false}
      onLeave={() => undefined}
    />,
  )
  await screen.findByRole('application', { name: 'Diagram' })
  await waitFor(() => expect(document.querySelector('.react-flow__node')).not.toBeNull())
}
const press = (key: string, options = {}) => fireEvent.keyDown(document.body, { key, ...options })
const ctrl = (key: string) => press(key, { ctrlKey: true })
const selected = () =>
  [...document.querySelectorAll<HTMLElement>('.react-flow__node.selected')].map(
    (item) => item.dataset.id,
  )
async function choose(...names: string[]) {
  for (const [index, name] of names.entries()) {
    const node = screen.getByRole('group', { name: new RegExp(`^${name}`) })
    if (index > 0) fireEvent.keyDown(window, { key: 'Shift', code: 'ShiftLeft', shiftKey: true })
    // the canvas takes a click only after it has measured what it shows
    await waitFor(() => {
      if (!node.classList.contains('selected')) fireEvent.click(node, { shiftKey: index > 0 })
      expect(node).toHaveClass('selected')
    })
    fireEvent.keyUp(window, { key: 'Shift', code: 'ShiftLeft' })
  }
}

/** What the clipboard has, as the browser gives it. */
const clipboard = (content: Record<string, string>) => ({
  clipboardData: {
    files: [],
    items: [],
    types: Object.keys(content),
    getData: (type: string) => content[type] ?? '',
  },
})
const paste = (content: Record<string, string>) =>
  fireEvent.paste(document.body, clipboard(content))
/** Runs what the browser does for a copy, and answers what was put in the clipboard. */
function listenToCopies() {
  const written: Record<string, string> = {}
  document.execCommand = vi.fn((command: string) => {
    const event = new Event(command, { bubbles: true, cancelable: true })
    const setData = (type: string, text: string) => {
      written[type] = text
    }
    document.dispatchEvent(Object.assign(event, { clipboardData: { setData } }))
    return true
  })
  return written
}

it('copies to another project, with the connections and the images, and new ids', async () => {
  const written = listenToCopies()
  await open()
  ctrl('a')
  await waitFor(() => expect(selected()).toHaveLength(4))
  ctrl('c')
  expect(written['text/plain']).toBe('Server\nWeb app\nREST API\nOrders')
  expect(JSON.parse(written[TYPE] ?? '')).toMatchObject({
    horizon: 1,
    assets: [{ id: 'project:logo', name: 'Our logo', aliases: ['brand'], data: 'data:,light' }],
  })
  cleanup()

  rust.steps = [{ diagram: {}, actor: 'user', at: 0, count: 0 }]
  render(
    <Views
      project={fakeProject({ id: OTHER, diagram_id: OTHER })}
      isPanelOpen={false}
      onLeave={() => undefined}
    />,
  )
  await screen.findByRole('heading', { name: 'Start with a component' })
  paste(written)

  await waitFor(() => expect(now().components).toHaveLength(3))
  expect(rust.batches).toHaveLength(1)
  expect(now().connections).toHaveLength(2)
  expect(now().components?.map(({ icon }) => icon)).toEqual([
    'project:its-copy',
    'nodejs',
    undefined,
  ])
  const ids = [...(now().components ?? []), ...(now().groups ?? [])].map(({ id }) => id)
  expect(ids.filter((id) => ['web', 'api', 'db', 'server'].includes(id))).toEqual([])
  expect(JSON.stringify(rust.batches)).not.toContain('pin')
})

it('duplicates only the connections between what is chosen, and selects the copies', async () => {
  await open()
  await choose('Web app', 'REST API')
  ctrl('d')

  await waitFor(() => expect(rust.batches).toHaveLength(1))
  expect(rust.batches[0]?.map(({ op }) => op)).toEqual([
    'add_component',
    'add_component',
    'connect',
  ])
  await waitFor(() => expect(selected()).toEqual(['new-copy-web', 'new-copy-api']))
})

it('puts what is pasted in the group that is selected', async () => {
  const written = listenToCopies()
  await open()
  await choose('Orders')
  ctrl('c')
  await choose('Server')
  paste(written)

  await waitFor(() => expect(rust.batches).toHaveLength(1))
  expect(rust.batches[0]).toMatchObject([{ op: 'add_component', name: 'Orders', group: 'server' }])
})

it('pastes from a clipboard that keeps only plain text', async () => {
  const writeText = vi.fn(async () => undefined)
  vi.stubGlobal('navigator', { userAgent: '', clipboard: { writeText } })
  await open()
  await choose('Orders')
  ctrl('c')
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('Orders'))
  paste({ 'text/plain': 'Orders' })
  await waitFor(() => expect(rust.batches).toHaveLength(1))
})

it('cuts: the copy stays, and a group leaves with all it holds', async () => {
  const written = listenToCopies()
  await open()
  await choose('Server')
  ctrl('x')

  await waitFor(() =>
    expect(rust.batches).toEqual([
      [{ op: 'remove_group', target: 'server', content: 'with_content' }],
    ]),
  )
  expect(written['text/plain']).toBe('Server\nREST API')
})

it('says why something that is not trusted was not pasted', async () => {
  await open()
  rust.copiedError = {
    code: 'INVALID_VALUE',
    message: 'this cannot be pasted: damaged',
    problems: [],
  }
  paste({ [TYPE]: '{"horizon":1}', 'text/plain': 'x' })

  expect(await screen.findByText(/this cannot be pasted: damaged/)).toBeVisible()
  expect(rust.batches).toEqual([])
})

it('proposes the import of a pasted flowchart, and the quick entry for another text', async () => {
  await open()
  paste({ 'text/plain': 'flowchart LR\n a --> b' })
  expect(useMermaidStore.getState().text).toBe('flowchart LR\n a --> b')

  paste({ 'text/plain': 'web > cache\n' })
  const field = screen.getByRole('textbox', { name: 'Write a connection' })
  expect(field).toHaveValue('web > cache')
  expect(field).toHaveFocus()
  expect(rust.batches).toEqual([])
})

it('undo_names_agent: one undo takes back its batch, and one redo does it again', async () => {
  await open()
  await change({ ...DIAGRAM, components: [] }, 'agent:claude-code', 8)
  await waitFor(() => expect(screen.queryByRole('group', { name: 'Orders' })).toBeNull())

  ctrl('z')
  expect(await screen.findByText('Undone: 8 changes by Claude Code')).toBeVisible()
  expect(now()).toBe(DIAGRAM)
  press('z', { ctrlKey: true, shiftKey: true })
  expect(await screen.findByText('Done again: 8 changes by Claude Code')).toBeVisible()
  ctrl('z')
  await waitFor(() => expect(now()).toBe(DIAGRAM))
  press('y', { ctrlKey: true })
  await waitFor(() => expect(now().components).toEqual([]))
})

it('undoes the drawing and the diagram in the order they changed', async () => {
  rust.marks = [NOTE]
  await open()
  await choose('Orders')
  press('Delete')
  await waitFor(() => expect(rust.batches).toHaveLength(1))
  act(() => selectMarks(['note']))
  press('Delete')
  await waitFor(() => expect(rust.marks).toEqual([]))

  ctrl('z')
  expect(await screen.findByText('Undone: drawing')).toBeVisible()
  await waitFor(() => expect(rust.marks).toEqual([NOTE]))
  expect(rust.undone).toEqual([])
  ctrl('z')
  expect(await screen.findByText('Undone: Deleted Orders')).toBeVisible()
})

it('says nothing when there is nothing to undo', async () => {
  await open()
  ctrl('z')
  ctrl('y')
  await waitFor(() => expect(rust.undone).toEqual([]))
  expect(screen.queryByText(/Undone|Done again/)).toBeNull()
})

it('shortcut_ignored_in_input', async () => {
  await open()
  await choose('Orders')
  const field = screen.getByRole('textbox', { name: 'Write a connection' })
  await userEvent.type(field, 'web')
  for (const key of ['z', 'a', 'd', 'x', 'c']) {
    expect(fireEvent.keyDown(field, { key, ctrlKey: true })).toBe(true)
  }
  fireEvent.keyDown(field, { key: 'Delete' })
  fireEvent.paste(field, clipboard({ 'text/plain': 'flowchart LR\n a --> b' }))

  expect(rust.batches).toEqual([])
  expect(rust.undone).toEqual([])
  expect(useMermaidStore.getState().text).toBeNull()
  expect(selected()).toEqual(['db'])
})

it('deletes 10 items without a question, and offers to undo', async () => {
  const components = Array.from({ length: 10 }, (_, index) => ({
    id: `${index}`,
    name: `C${index}`,
  }))
  rust.steps = [{ diagram: { components }, actor: 'user', at: 0, count: 0 }]
  await open()
  ctrl('a')
  await waitFor(() => expect(selected()).toHaveLength(10))
  press('Delete')

  expect(await screen.findByText('Deleted 10 items')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(now().components).toHaveLength(10))
})

it('selects the nearest item with Alt and an arrow, and says its name', async () => {
  await open()
  await choose('Web app')
  press('ArrowRight', { altKey: true })
  await waitFor(() => expect(selected()).toEqual(['api']))
  expect(screen.getByRole('group', { name: /^REST API.*, selected$/ })).toHaveFocus()
})
