import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Diagram, Operation } from '@/ipc'
import { fakeLayout, lineUp } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'
import { arrange, tidyUp } from './arrange'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const DIAGRAM: Diagram = {
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', group: 'server' },
  ],
  groups: [{ id: 'server', name: 'Server' }],
}
/** The components are at 0 and 300, 184 wide and 60 high, and the group is at 0, 200. */
const GEOMETRY = lineUp(DIAGRAM, 1)

let rust: { diagram: Diagram; batches: Operation[][]; error: unknown }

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
  rust = { diagram: DIAGRAM, batches: [], error: null }
  mockIPC(
    (command, args) => {
      if (command === 'get_diagram') return { diagram: rust.diagram, revision: 1, geometry: null }
      if (command === 'get_drawing') return []
      if (command === 'apply_batch') {
        if (rust.error) throw rust.error
        rust.batches.push((args as { operations: Operation[] }).operations)
        return { revision: 2, created: {}, changed_ids: [] }
      }
      return null
    },
    { shouldMockEvents: true },
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open() {
  render(<Views project={PROJECT} isPanelOpen={false} onLeave={() => {}} />)
  return screen.findByRole('group', { name: 'Web app' })
}
/** The canvas takes a click only after it has measured what it shows. */
async function openSelected() {
  const web = await open()
  await waitFor(() => {
    fireEvent.click(web)
    expect(screen.getByRole('group', { name: 'Web app, selected' })).toBeInTheDocument()
  })
}
const place = () =>
  screen.getByRole('group', { name: /Web app/ }).style.transform.replaceAll(' ', '')

it('moves what is selected with the arrow keys, and saves every place once', async () => {
  await openSelected()

  for (let i = 0; i < 3; i++) fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.keyDown(document.body, { key: 'ArrowUp' })
  expect(place()).toBe('translate(24px,-8px)')
  expect(rust.batches).toEqual([])
  fireEvent.keyUp(document.body, { key: 'ArrowRight' })

  await waitFor(() => expect(rust.batches).toHaveLength(1))
  expect(rust.batches[0]).toContainEqual({ op: 'pin', target: 'web', position: { x: 24, y: -8 } })
})

it('esc_restores: Escape brings everything back, and saves nothing', async () => {
  await openSelected()

  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.keyDown(document.body, { key: 'Escape' })

  expect(place()).toBe('translate(0px)')
  expect(rust.batches).toEqual([])
})

it('brings everything back when it is not saved', async () => {
  rust.error = { code: 'DB_READ_ONLY', message: 'the disk is full' }
  await openSelected()

  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.keyUp(document.body, { key: 'ArrowRight' })

  expect(await screen.findByText(/Not saved: the disk is full/)).toBeVisible()
  await waitFor(() => expect(place()).toBe('translate(0px)'))
})

it('gives the places back to the layout with Tidy up', async () => {
  const [web, ...others] = DIAGRAM.components ?? []
  if (web) rust.diagram = { ...DIAGRAM, components: [{ ...web, pin: { x: 8, y: 8 } }, ...others] }
  await open()

  await userEvent.click(screen.getByRole('button', { name: 'Tidy up' }))

  await waitFor(() => expect(rust.batches).toEqual([tidyUp(rust.diagram)]))
  expect(rust.batches[0]).toEqual([{ op: 'unpin', target: 'web' }, { op: 'relayout' }])
})

it('starts again from nothing with Tidy up, also when nothing is pinned', () => {
  // small changes can leave a board that a whole layout draws better
  expect(tidyUp(DIAGRAM)).toEqual([{ op: 'relayout' }])
})

it('changes the group of a component that is dropped in or out of it', () => {
  const inside = {
    ...GEOMETRY,
    boxes: { ...GEOMETRY.boxes, web: { x: 10, y: 220, w: 184, h: 60 } },
  }

  // the layout of this test draws the API out of its group
  expect(arrange({ diagram: DIAGRAM, geometry: inside }, ['web', 'api'])).toEqual([
    { op: 'move_to_group', target: 'web', group: 'server' },
    { op: 'pin', target: 'web', position: { x: 10, y: 220 } },
    { op: 'move_to_group', target: 'api', group: null },
    { op: 'pin', target: 'api', position: { x: 300, y: 0 } },
  ])
  const linked = { ...DIAGRAM, connections: [{ id: 'a', from: 'web', to: 'server' }] }
  expect(arrange({ diagram: linked, geometry: inside }, ['web'])[0]).toMatchObject({ op: 'pin' })
})
