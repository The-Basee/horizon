import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient, type LayoutQuestion, type LayoutResult, type LayoutWorker } from './client'

/** A worker that answers when the test says so. */
class FakeWorker implements LayoutWorker {
  onmessage: LayoutWorker['onmessage'] = null
  onerror: LayoutWorker['onerror'] = null
  asked: LayoutQuestion[] = []
  isStopped = false

  postMessage(question: LayoutQuestion) {
    this.asked.push(question)
  }

  terminate() {
    this.isStopped = true
  }

  answer(result?: LayoutResult) {
    const question = this.asked.at(-1)
    if (!question) throw new Error('nothing was asked')
    const data = {
      kind: 'result',
      request: question.request,
      result: result ?? placed(question.revision),
    } as const
    this.onmessage?.(new MessageEvent('message', { data }))
  }
}

function placed(revision: number): LayoutResult {
  const bounds = { x: 0, y: 0, w: 0, h: 0 }
  return {
    ok: true,
    geometry: { revision, bounds, boxes: {}, groups: {}, routes: {}, text: {} },
  }
}

function setUp(onFontsReady?: () => void) {
  const workers: FakeWorker[] = []
  const client = createClient({
    onFontsReady,
    startWorker: () => {
      const worker = new FakeWorker()
      workers.push(worker)
      return worker
    },
  })
  const worker = (index = 0) => {
    const found = workers[index]
    if (!found) throw new Error(`worker ${index} was not started`)
    return found
  }
  return { client, workers, worker }
}

describe('createClient', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('gives the layout of the revision', async () => {
    const { client, worker } = setUp()

    const result = client.layout({}, 7)
    worker().answer()

    expect(await result).toEqual(placed(7))
  })

  it('uses only the last of 5 quick changes', async () => {
    const { client, worker } = setUp()

    const results = [1, 2, 3, 4, 5].map((revision) => client.layout({}, revision))
    worker().answer()
    worker().answer()

    expect(await Promise.all(results)).toEqual(Array(5).fill(placed(5)))
    expect(worker().asked.map(({ revision }) => revision)).toEqual([1, 5])
  })

  it('stops a worker that takes more than 5 s, and starts another', async () => {
    const { client, workers, worker } = setUp()

    const slow = client.layout({}, 1)
    await vi.advanceTimersByTimeAsync(4999)
    expect(worker().isStopped).toBe(false)
    await vi.advanceTimersByTimeAsync(1)

    expect(await slow).toMatchObject({ ok: false, code: 'TIMEOUT' })
    expect(worker().isStopped).toBe(true)
    const again = client.layout({}, 2)
    worker(1).answer()
    expect(await again).toEqual(placed(2))
    expect(workers).toHaveLength(2)
  })

  it('goes on with the newest change after a timeout', async () => {
    const { client, worker } = setUp()

    const results = [client.layout({}, 1), client.layout({}, 2)]
    await vi.advanceTimersByTimeAsync(5000)
    worker(1).answer()

    expect(await Promise.all(results)).toEqual([placed(2), placed(2)])
  })

  it('reports a failure of the engine, and the next change works', async () => {
    const { client, workers, worker } = setUp()

    const broken = client.layout({}, 1)
    worker().answer({ ok: false, code: 'LAYOUT_FAILED', detail: 'why' })
    expect(await broken).toEqual({ ok: false, code: 'LAYOUT_FAILED', detail: 'why' })

    const again = client.layout({}, 2)
    worker().answer()
    expect(await again).toEqual(placed(2))
    expect(workers).toHaveLength(1)
  })

  it('reports a worker that cannot start', async () => {
    const { client, worker } = setUp()

    const result = client.layout({}, 1)
    worker().onerror?.(new ErrorEvent('error', { message: 'blocked' }))

    expect(await result).toEqual({ ok: false, code: 'LAYOUT_FAILED', detail: 'blocked' })
  })

  it('answers what was waiting when it is closed', async () => {
    const { client, workers, worker } = setUp()

    const results = [client.layout({}, 1), client.layout({}, 2)]
    client.close()

    expect(await Promise.all(results)).toEqual([
      { ok: false, code: 'LAYOUT_FAILED', detail: 'the layout was closed' },
      { ok: false, code: 'LAYOUT_FAILED', detail: 'the layout was closed' },
    ])
    expect(worker().isStopped).toBe(true)
    expect(workers).toHaveLength(1)
  })

  it('says when the fonts arrive after a layout', () => {
    const onFontsReady = vi.fn()
    const { client, worker } = setUp(onFontsReady)

    client.layout({}, 1)
    worker().onmessage?.(new MessageEvent('message', { data: { kind: 'fonts_ready' } }))

    expect(onFontsReady).toHaveBeenCalledOnce()
  })
})
