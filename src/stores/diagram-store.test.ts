import { mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, expect, it, vi } from 'vitest'
import { type DiagramView, events } from '@/ipc'
import { openDiagram, useDiagramStore } from './diagram-store'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const OTHER = '01931b9e-7c1a-7000-8000-000000000002'

let stop = () => {}

afterEach(() => stop())

/** A Rust side whose reads are answered by hand, in the order they were asked. */
function rust() {
  const reads: ((revision: number) => void)[] = []
  const calls: string[] = []
  mockIPC(
    (command, args) => {
      calls.push(command)
      if (command === 'get_diagram') {
        return new Promise<DiagramView>((resolve) => {
          reads.push((revision) =>
            resolve({ diagram: { title: `r${revision}` }, revision, geometry: null }),
          )
        })
      }
      if (command === 'apply_batch') return { revision: 1, created: {}, changed_ids: [], args }
    },
    { shouldMockEvents: true },
  )
  return { reads, calls }
}

const changed = (revision: number, diagram_id = ID) =>
  events.diagramChanged.emit({
    diagram_id,
    revision,
    actor: 'agent:Claude Code',
    changed_ids: [],
  })

const revision = () => useDiagramStore.getState().revision

it('shows a change made by an agent without a reload', async () => {
  const { reads } = rust()
  stop = openDiagram(ID)
  await vi.waitFor(() => expect(reads).toHaveLength(1))
  reads[0]?.(1)
  await vi.waitFor(() => expect(useDiagramStore.getState().status).toBe('ready'))

  await changed(2)
  await vi.waitFor(() => expect(reads).toHaveLength(2))
  reads[1]?.(2)

  await vi.waitFor(() => expect(revision()).toBe(2))
  expect(useDiagramStore.getState().diagram?.title).toBe('r2')
})

it('keeps the newest revision when events arrive in the wrong order', async () => {
  const { reads } = rust()
  stop = openDiagram(ID)
  await vi.waitFor(() => expect(reads).toHaveLength(1))
  reads[0]?.(3)
  await vi.waitFor(() => expect(revision()).toBe(3))

  await changed(5)
  await changed(4)
  await vi.waitFor(() => expect(reads).toHaveLength(2))
  reads[1]?.(5)
  await vi.waitFor(() => expect(revision()).toBe(5))
  await changed(2)

  expect(reads).toHaveLength(2)
  expect(revision()).toBe(5)
})

it('does not lose an event that arrives before the first read is answered', async () => {
  const { reads } = rust()
  stop = openDiagram(ID)
  await vi.waitFor(() => expect(reads).toHaveLength(1))

  await changed(2)
  reads[0]?.(1)

  await vi.waitFor(() => expect(reads).toHaveLength(2))
  reads[1]?.(2)
  await vi.waitFor(() => expect(revision()).toBe(2))
})

it('forgets the diagram when it is closed, and reads it again when it is opened again', async () => {
  const { reads } = rust()
  stop = openDiagram(ID)
  await vi.waitFor(() => expect(reads).toHaveLength(1))
  reads[0]?.(3)
  await vi.waitFor(() => expect(revision()).toBe(3))

  stop()
  expect(useDiagramStore.getState()).toMatchObject({ diagramId: null, diagram: null })

  stop = openDiagram(ID)
  await vi.waitFor(() => expect(reads).toHaveLength(2))
  reads[1]?.(4)
  await vi.waitFor(() => expect(revision()).toBe(4))
})

it('reads once for several close events', async () => {
  const { reads } = rust()
  stop = openDiagram(ID)
  await vi.waitFor(() => expect(reads).toHaveLength(1))
  reads[0]?.(1)
  await vi.waitFor(() => expect(revision()).toBe(1))

  await Promise.all([changed(2), changed(3), changed(4)])
  await vi.waitFor(() => expect(reads).toHaveLength(2))
  reads[1]?.(4)

  await vi.waitFor(() => expect(revision()).toBe(4))
  expect(reads).toHaveLength(2)
})

it('ignores the events of another diagram', async () => {
  const { reads } = rust()
  stop = openDiagram(ID)
  await vi.waitFor(() => expect(reads).toHaveLength(1))
  reads[0]?.(1)
  await vi.waitFor(() => expect(revision()).toBe(1))

  await changed(9, OTHER)

  expect(reads).toHaveLength(1)
})

it('says why a diagram cannot be shown', async () => {
  mockIPC(
    (command) => {
      if (command === 'get_diagram') {
        throw { code: 'NOT_FOUND', message: 'this diagram does not exist', problems: [] }
      }
    },
    { shouldMockEvents: true },
  )

  stop = openDiagram(ID)

  await vi.waitFor(() => expect(useDiagramStore.getState().status).toBe('error'))
  expect(useDiagramStore.getState().message).toBe('this diagram does not exist')
})

it('sends a batch and waits for Rust before the screen changes', async () => {
  const { reads, calls } = rust()
  stop = openDiagram(ID)
  await vi.waitFor(() => expect(reads).toHaveLength(1))
  reads[0]?.(0)
  await vi.waitFor(() => expect(useDiagramStore.getState().status).toBe('ready'))

  const result = await useDiagramStore.getState().apply([{ op: 'relayout' }])

  expect(result.revision).toBe(1)
  expect(calls).toContain('apply_batch')
  expect(revision()).toBe(0)
})
