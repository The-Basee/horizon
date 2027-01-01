import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useImportStore } from '@/features/kit'
import { type Diagram, type DiagramView, events } from '@/ipc'
import { dropFiles, holdFiles } from '@/test/drag-files'
import { fakeLayout, lineUp } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const WEB = { id: 'web', name: 'Web app' }
const API = { id: 'api', name: 'REST API', subtitle: 'Go' }
const HTTPS = { id: 'https', from: 'web', to: 'api', label: 'HTTPS' }

let layout: ReturnType<typeof fakeLayout>
/** The Rust side: what it holds, and what it was asked to save. */
let rust: { view: DiagramView; error: unknown; saved: unknown[] }

beforeEach(() => {
  layout = fakeLayout()
  isMovementReduced(false)
  // jsdom gives no size
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1000)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600)
  rust = { view: { diagram: {}, revision: 0, geometry: null }, error: null, saved: [] }
  mockIPC(
    (command, args) => {
      if (command === 'save_layout') rust.saved.push(args)
      if (command === 'get_drawing') return []
      if (command !== 'get_diagram') return null
      if (rust.error) throw rust.error
      return structuredClone(rust.view)
    },
    { shouldMockEvents: true },
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function isMovementReduced(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches }))
}

function holds(diagram: Diagram, revision: number, geometry: string | null = null) {
  rust.view = { diagram, revision, geometry }
}

/** A batch that did not come from this window. */
async function agentChanges(diagram: Diagram, revision: number) {
  holds(diagram, revision)
  await events.diagramChanged.emit({
    diagram_id: ID,
    revision,
    actor: 'agent:Claude Code',
    changed_ids: [],
  })
}

const open = (onLeave = () => {}) =>
  render(<Views project={PROJECT} isPanelOpen={false} onLeave={onLeave} />)
const component = (name: string | RegExp) => screen.findByRole('group', { name })
const leftOf = (element: HTMLElement) =>
  Number.parseFloat(element.style.transform.split('(')[1] ?? '')
const view = () => document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform

it('shows the components and the connections', async () => {
  holds({ components: [WEB, API], connections: [HTTPS] }, 1)
  open()

  expect(await component('Web app')).toBeInTheDocument()
  expect(await component('REST API, Go')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Web app to REST API: HTTPS' })).toBeInTheDocument()
})

it('shows the title over the diagram and the legend under it, without a new layout', async () => {
  const diagram = { title: 'Shop', components: [WEB, API], connections: [HTTPS], show_legend: true }
  holds(diagram, 3, JSON.stringify(lineUp(diagram, 3)))
  open()

  expect(await screen.findByRole('img', { name: 'Shop' })).toBeInTheDocument()
  expect(screen.getByText('Shop')).toBeInTheDocument()
  expect(screen.getByText('Request')).toBeInTheDocument()
  expect(layout.asked).toEqual([])
})

it('shows a batch applied from outside the interface, without a reload', async () => {
  holds({ components: [WEB] }, 1)
  open()
  await component('Web app')

  await agentChanges({ components: [WEB, API] }, 2)

  expect(
    await screen.findByRole('group', { name: 'REST API, Go' }, { timeout: 2000 }),
  ).toBeVisible()
})

it('opens with the saved layout, without a new one', async () => {
  const diagram = { components: [WEB, API] }
  holds(diagram, 7, JSON.stringify(lineUp(diagram, 7)))
  open()

  await component('Web app')

  expect(layout.asked).toEqual([])
  expect(rust.saved).toEqual([])
})

it('computes a layout that is missing or old, and saves it with its revision', async () => {
  const diagram = { components: [WEB, API] }
  holds(diagram, 7)
  open()

  await component('Web app')

  expect(layout.asked.at(-1)).toBe(7)
  await waitFor(() => expect(rust.saved).toHaveLength(1))
  expect(rust.saved).toEqual([
    { diagramId: ID, revision: 7, geometry: JSON.stringify(lineUp(diagram, 7)) },
  ])
})

it('shows a layout made before the fonts, and does not save it', async () => {
  layout.isRough = true
  holds({ components: [WEB, API] }, 7)
  open()

  await component('Web app')

  expect(rust.saved).toEqual([])
})

it('gives the last places to the layout, which stays close to them', async () => {
  const before = { components: [WEB] }
  holds({ components: [WEB, API] }, 7)
  const geometry = lineUp(before, 6)
  const previous = { diagram: before, geometry: JSON.stringify(geometry) }
  rust.view = { ...rust.view, previous }
  open()

  await component('Web app')

  expect(layout.previous).toEqual({ diagram: before, geometry })
})

it('keeps the picture when the layout fails, and tries again', async () => {
  holds({ components: [WEB] }, 1)
  open()
  await component('Web app')

  layout.isBroken = true
  await agentChanges({ components: [WEB, API] }, 2)

  expect(
    await screen.findByText('The layout could not be updated. Your changes are saved.'),
  ).toBeInTheDocument()
  expect(await component('Web app')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
  layout.isBroken = false
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

  expect(await component('REST API, Go')).toBeInTheDocument()
  expect(screen.queryByText(/could not be updated/)).not.toBeInTheDocument()
})

it('says how to start when the diagram is empty, then shows the first component', async () => {
  open()
  expect(await screen.findByRole('heading', { name: 'Start with a component' })).toBeInTheDocument()
  expect(screen.getByText('Press A and type a name, for example PostgreSQL')).toBeInTheDocument()

  await agentChanges({ components: [WEB] }, 1)

  expect(await component('Web app')).toBeInTheDocument()
  expect(screen.queryByText('Start with a component')).not.toBeInTheDocument()
})

it('says why a diagram cannot be read, and reads it again', async () => {
  const handleLeave = vi.fn()
  rust.error = { code: 'DAMAGED', message: 'this project is damaged', problems: [] }
  open(handleLeave)

  expect(await screen.findByRole('alert')).toHaveTextContent('this project is damaged')
  await userEvent.click(screen.getByRole('button', { name: 'Back to projects' }))
  expect(handleLeave).toHaveBeenCalledOnce()

  rust.error = null
  holds({ components: [WEB] }, 1)
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await component('Web app')).toBeInTheDocument()
})

it('moves an item little by little, and from where it is when another change arrives', async () => {
  const frames = framesByHand()
  holds({ components: [WEB, API] }, 1)
  open()
  const api = await component('REST API, Go')
  expect(leftOf(api)).toBe(300)

  await agentChanges({ components: [API, WEB] }, 2)
  await waitFor(() => expect(frames.isWaiting()).toBe(true))
  frames.run(0)
  frames.run(50)
  await waitFor(() => expect(leftOf(api)).not.toBe(300))
  const onTheWay = leftOf(api)
  expect(onTheWay).not.toBe(0)

  await agentChanges({ components: [WEB, API] }, 3)
  await waitFor(() => expect(layout.asked.at(-1)).toBe(3))
  await waitFor(() => expect(rust.saved).toHaveLength(3))
  frames.run(1000)
  await waitFor(() => expect(leftOf(api)).toBe(onTheWay))
  frames.run(1200)
  await waitFor(() => expect(leftOf(api)).toBe(300))
})

it('does not move the items little by little when the system asks for less movement', async () => {
  isMovementReduced(true)
  const frames = framesByHand()
  holds({ components: [WEB, API] }, 1)
  open()
  const api = await component('REST API, Go')

  await agentChanges({ components: [API, WEB] }, 2)

  await waitFor(() => expect(leftOf(api)).toBe(0))
  expect(frames.isWaiting()).toBe(false)
})

it('fits the diagram with Shift+1 and shows its real size with Shift+0, but not while typing', async () => {
  isMovementReduced(true)
  holds({ components: Array.from({ length: 10 }, (_, n) => ({ id: `${n}`, name: `C${n}` })) }, 1)
  render(<input aria-label="Name" />)
  open()
  await component('C0')
  const zoom = () => screen.getByRole('button', { name: /^Zoom/ }).textContent
  await waitFor(() => expect(zoom()).toBe('30%'))

  await userEvent.keyboard('{Shift>}[Digit0]{/Shift}')
  await waitFor(() => expect(zoom()).toBe('100%'))
  await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), '{Shift>}[Digit1]{/Shift}')
  expect(zoom()).toBe('100%')
  await userEvent.click(document.body)
  await userEvent.keyboard('{Shift>}[Digit1]{/Shift}')
  await waitFor(() => expect(zoom()).toBe('30%'))
})

it('moves with the wheel, zooms with Ctrl and the wheel, and stops at 400% and 10%', async () => {
  holds({ components: [WEB] }, 1)
  open()
  await component('Web app')
  const pane = document.querySelector('.react-flow__pane')
  if (!pane) throw new Error('there is no pane')
  const zoom = () => screen.getByRole('button', { name: /^Zoom/ }).textContent

  // a wheel before the diagram is centered would be lost
  await waitFor(() => expect(view()).toBe('translate(350px, 270px) scale(1)'))
  fireEvent.wheel(pane, { deltaX: 20, deltaY: 30 })
  await waitFor(() => expect(view()).toBe('translate(330px, 240px) scale(1)'))
  for (let n = 0; n < 20; n++) fireEvent.wheel(pane, { deltaY: -100, ctrlKey: true })
  await waitFor(() => expect(zoom()).toBe('400%'))
  for (let n = 0; n < 40; n++) fireEvent.wheel(pane, { deltaY: 100, ctrlKey: true })
  await waitFor(() => expect(zoom()).toBe('10%'))
})

it('moves with Shift and the arrows, and zooms with + and -, around the middle', async () => {
  holds({ groups: [{ id: 'data', name: 'Data' }], components: [WEB] }, 1)
  render(<input aria-label="Name" />)
  open()
  const web = await component('Web app')
  const zoom = () => screen.getByRole('button', { name: /^Zoom/ }).textContent
  await waitFor(() => expect(view()).toBe('translate(350px, 270px) scale(1)'))

  await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowDown}{/Shift}')
  await waitFor(() => expect(view()).toBe('translate(270px, 190px) scale(1)'))
  // the arrows alone are for the selection
  await userEvent.keyboard('{ArrowLeft}{ArrowUp}')
  expect(view()).toBe('translate(270px, 190px) scale(1)')
  web.focus()
  await userEvent.keyboard('{Shift>}{ArrowLeft}{ArrowUp}{/Shift}')
  await waitFor(() => expect(view()).toBe('translate(350px, 270px) scale(1)'))

  await userEvent.keyboard('+')
  await waitFor(() => expect(zoom()).toBe('125%'))
  await userEvent.keyboard('--')
  await waitFor(() => expect(zoom()).toBe('80%'))
  await userEvent.type(
    screen.getByRole('textbox', { name: 'Name' }),
    '+-{Shift>}{ArrowRight}{/Shift}',
  )
  expect(zoom()).toBe('80%')
  await userEvent.click(document.body)
  await userEvent.keyboard('=')
  await waitFor(() => expect(view()).toBe('translate(350px, 270px) scale(1)'))
})

it('keeps the middle of the view when the window gets smaller', async () => {
  holds({ components: [WEB] }, 1)
  open()
  await component('Web app')
  await waitFor(() => expect(view()).toBe('translate(350px, 270px) scale(1)'))

  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(500)
  fireEvent(window, new Event('resize'))

  await waitFor(() => expect(view()).toBe('translate(250px, 220px) scale(1)'))
})

/** `requestAnimationFrame` that waits for the test, which gives the time. */
function framesByHand() {
  let waiting = new Map<number, FrameRequestCallback>()
  let last = 0
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    last += 1
    waiting.set(last, callback)
    return last
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => waiting.delete(id))
  return {
    isWaiting: () => waiting.size > 0,
    run: (now: number) => {
      const callbacks = [...waiting.values()]
      waiting = new Map()
      for (const callback of callbacks) callback(now)
    },
  }
}

it('shows the icons of the kit, and a letter for one that does not exist', async () => {
  const href = 'data:image/svg+xml,go'
  const asked: unknown[] = []
  mockIPC(
    (command, args) => {
      if (command === 'get_diagram') return structuredClone(rust.view)
      if (command === 'get_drawing') return []
      if (command !== 'get_assets') return null
      asked.push((args as { keys: string[] }).keys)
      return [{ key: 'canvas-go', light: href, dark: null, background: 'none' }]
    },
    { shouldMockEvents: true },
  )
  const api = { ...API, icon: 'canvas-go' }
  const web = { ...WEB, icon: 'canvas-missing' }
  holds({ components: [web, api] }, 1)
  open()

  const shown = await component('REST API, Go')
  await waitFor(() => expect(shown.querySelector('image')).toHaveAttribute('href', href))
  expect(await component('Web app')).toHaveTextContent(/^WWeb app$/)

  await agentChanges({ components: [web, { ...api, name: 'Public API' }] }, 2)
  expect((await component('Public API, Go')).querySelector('image')).toHaveAttribute('href', href)
  expect(asked).toEqual([['canvas-missing', 'canvas-go']])
})

it('adds an image that is dropped on it, changes the icon of a component, and says a refusal', async () => {
  holds({ components: [WEB] }, 1)
  const batches: unknown[] = []
  mockIPC(
    (command, args) => {
      const { fileName, operations } = args as { fileName: string; operations: unknown[] }
      if (command === 'get_diagram') return structuredClone(rust.view)
      if (command === 'apply_batch') {
        batches.push(...operations)
        return { revision: 2, created: {}, changed_ids: [] }
      }
      if (command === 'read_dropped') return []
      if (command !== 'import_asset') return command.startsWith('get_') ? [] : null
      if (fileName === 'bad.svg') throw { code: 'IMAGE_REFUSED', message: 'it is not an image' }
      return { key: `project:${fileName}`, name: fileName, has_other_font: false, was_there: false }
    },
    { shouldMockEvents: true },
  )
  useImportStore.setState(useImportStore.getInitialState(), true)
  open()
  const web = await component('Web app')

  // the system tells it again and again while the files are held
  await waitFor(async () => {
    await holdFiles(web)
    expect(screen.getByText('Drop to change the icon of Web app')).toBeInTheDocument()
  })
  await dropFiles(web, 'a.svg')
  expect(await screen.findByText('1 added to this project.')).toBeInTheDocument()
  await dropFiles(screen.getByRole('application'), 'b.svg')
  await waitFor(() => expect(batches).toHaveLength(2))
  fireEvent.paste(document.body, {
    clipboardData: { files: [], types: ['text/plain'], getData: () => '<svg/>' },
  })
  await waitFor(() => expect(batches).toHaveLength(3))
  await dropFiles(web, 'bad.svg')

  expect(
    await screen.findByText('bad.svg could not be added: it is not an image.'),
  ).toBeInTheDocument()
  expect(batches).toMatchObject([
    { op: 'update_component', target: 'web', patch: { icon: 'project:a.svg' } },
    { op: 'add_component', name: 'b.svg', icon: 'project:b.svg', group: null },
    { op: 'add_component', icon: 'project:Pasted image.svg' },
  ])
})
