import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Diagram } from '@/ipc'
import { fakeLayout, lineUp } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const LONG = 'Service that sends the invoices of the customers to the accounting'
const ARABIC = 'خدمة إرسال الفواتير إلى العملاء ثم إلى قسم المحاسبة'
const DIAGRAM: Diagram = {
  components: [
    { id: 'long', name: LONG, subtitle: 'Go' },
    { id: 'web', name: 'Web app' },
    { id: 'arabic', name: ARABIC },
  ],
  groups: [{ id: 'group', name: 'Everything that the customers never see' }],
}
/** What the canvas has a place for. */
const CUT: Record<string, string> = { long: 'Service that…', arabic: 'خدمة…', group: 'Everything…' }

beforeEach(() => {
  fakeLayout()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // jsdom gives no size
  for (const name of ['clientWidth', 'offsetWidth'] as const) {
    vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(1000)
  }
  for (const name of ['clientHeight', 'offsetHeight'] as const) {
    vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(600)
  }
  const geometry = lineUp(DIAGRAM, 1)
  for (const [id, name] of Object.entries(CUT)) {
    geometry.text[id] = { name: [name], subtitle: [], cut: true }
  }
  mockIPC(
    (command) => {
      if (command === 'get_drawing') return []
      if (command !== 'get_diagram') return null
      return { diagram: DIAGRAM, revision: 1, geometry: JSON.stringify(geometry) }
    },
    { shouldMockEvents: true },
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function item(name: string | RegExp) {
  if (!document.querySelector('.react-flow')) {
    render(
      <Views
        project={fakeProject({ id: ID, diagram_id: ID })}
        isPanelOpen={false}
        onLeave={() => {}}
      />,
    )
  }
  return screen.findByRole('group', { name })
}

it('shows the name and the subtitle that were cut, while the pointer is on the component', async () => {
  const long = await item(`${LONG}, Go`)
  expect(screen.queryByText(LONG)).toBeNull()

  await userEvent.hover(long)
  expect(screen.getByText(LONG)).toBeVisible()
  expect(screen.getByText('Go')).toBeVisible()

  await userEvent.unhover(long)
  expect(screen.queryByText(LONG)).toBeNull()
})

it('shows them with the focus of the keyboard too, and the title of a group', async () => {
  const group = await item('Everything that the customers never see')

  await userEvent.keyboard('{Tab}')
  group.focus()
  expect(await screen.findByText('Everything that the customers never see')).toBeVisible()

  group.blur()
  await waitFor(() =>
    expect(screen.queryByText('Everything that the customers never see')).toBeNull(),
  )
})

it('shows the one that gets the focus while the pointer rests on another', async () => {
  const long = await item(`${LONG}, Go`)
  await userEvent.hover(await item('Everything that the customers never see'))

  await userEvent.keyboard('{Tab}')
  long.focus()

  expect(await screen.findByText(LONG)).toBeVisible()
  // and it stays while the pointer goes over a name that is whole
  await userEvent.hover(await item('Web app'))
  expect(screen.getByText(LONG)).toBeVisible()
})

it('shows nothing for a name that is whole', async () => {
  await userEvent.hover(await item('Web app'))

  // the drawing has it once
  expect(screen.getAllByText('Web app')).toHaveLength(1)
})

it('hides with Escape, for what is under it', async () => {
  await userEvent.hover(await item(`${LONG}, Go`))

  await userEvent.keyboard('{Escape}')
  expect(screen.queryByText(LONG)).toBeNull()

  await userEvent.hover(await item(ARABIC))
  expect(screen.getByText(ARABIC)).toBeVisible()
})

it('lets each text have its own direction', async () => {
  await userEvent.hover(await item(ARABIC))

  expect(screen.getByText(ARABIC)).toHaveAttribute('dir', 'auto')
})

it('leaves while the component moves or is renamed', async () => {
  const long = await item(`${LONG}, Go`)
  await waitFor(() => {
    fireEvent.click(long)
    expect(screen.getByRole('group', { name: `${LONG}, Go, selected` })).toBeInTheDocument()
  })
  await userEvent.hover(long)
  expect(screen.getByText(LONG)).toBeVisible()

  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  expect(screen.queryByText(LONG)).toBeNull()
  fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(await screen.findByText(LONG)).toBeVisible()

  fireEvent.doubleClick(long)
  expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue(LONG)
  expect(screen.queryByText(LONG, { selector: 'p' })).toBeNull()
})
