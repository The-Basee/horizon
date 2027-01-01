import { afterEach, expect, it, vi } from 'vitest'
import { createLayout } from './index.ts'

class FakeWorker {
  static all: FakeWorker[] = []
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  postMessage = vi.fn()
  isStopped = false
  terminate() {
    this.isStopped = true
  }
  constructor(readonly url: string | URL) {
    FakeWorker.all.push(this)
  }
}

afterEach(() => {
  FakeWorker.all = []
  vi.unstubAllGlobals()
})

function start() {
  vi.stubGlobal('Worker', FakeWorker)
  const client = createLayout()
  const answer = client.layout({}, 1)
  const [ours, elk] = FakeWorker.all as [FakeWorker, FakeWorker]
  return { client, answer, ours, elk }
}

it('starts the worker of ELK from the page, and joins it to ours', async () => {
  const { client, ours, elk, answer } = start()
  expect(FakeWorker.all).toHaveLength(2)
  expect(String(elk.url)).toContain('elk-worker')
  const port: MessagePort = ours.postMessage.mock.calls[0]?.[0].elk

  const heard = new Promise((resolve) => {
    port.onmessage = ({ data }) => resolve(data)
  })
  port.postMessage({ id: 1, cmd: 'register' })
  await vi.waitFor(() => expect(elk.postMessage).toHaveBeenCalledWith({ id: 1, cmd: 'register' }))
  elk.onmessage?.({ data: { id: 1 } })
  expect(await heard).toEqual({ id: 1 })

  client.close()
  await answer
})

it('fails when ELK does not start, and stops both workers', async () => {
  const { elk, answer } = start()
  elk.onerror?.({ message: 'not found' })
  expect(await answer).toEqual({ ok: false, code: 'LAYOUT_FAILED', detail: 'not found' })
  expect(FakeWorker.all.map(({ isStopped }) => isStopped)).toEqual([true, true])
})
