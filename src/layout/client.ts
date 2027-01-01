import type { Diagram } from '@/ipc'
import type { Placed } from './changes.ts'
import type { Geometry } from './types.ts'

/** After a failure, the caller keeps the geometry it has: never an empty canvas. */
export type LayoutResult =
  /** `isRough`: measured before the fonts were there. To show, not to save: what comes later would stay close to it. */
  | { ok: true; geometry: Geometry; isRough?: boolean }
  | { ok: false; code: 'LAYOUT_FAILED' | 'TIMEOUT'; detail: string }

export type LayoutQuestion = {
  request: number
  diagram: Diagram
  revision: number
  previous: Placed | null
}

export type LayoutAnswer =
  { kind: 'result'; request: number; result: LayoutResult } | { kind: 'fonts_ready' }

export type LayoutWorker = Pick<Worker, 'postMessage' | 'terminate'> & {
  onmessage: ((event: MessageEvent<LayoutAnswer>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
}

export type LayoutClient = {
  /**
   * Places a diagram. A newer request replaces the ones before it: all of them get the result of
   * the newest, whose revision is in the geometry. It stays close to `previous` when there is one.
   */
  layout: (diagram: Diagram, revision: number, previous?: Placed | null) => Promise<LayoutResult>
  /** Stops the worker. What was asked and not answered fails. */
  close: () => void
}

type ClientOptions = {
  startWorker: () => LayoutWorker
  /** The last result was measured before the fonts were there: ask again. */
  onFontsReady?: () => void
}

const TIMEOUT_MS = 5000

export function createClient({ startWorker, onFontsReady }: ClientOptions): LayoutClient {
  let worker: LayoutWorker | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let request = 0
  let running: number | undefined
  let next: LayoutQuestion | undefined
  let waiting: ((result: LayoutResult) => void)[] = []

  const stop = () => {
    clearTimeout(timer)
    worker?.terminate()
    worker = undefined
    running = undefined
  }

  const finish = (result: LayoutResult) => {
    clearTimeout(timer)
    running = undefined
    // the diagram changed during the work: this result is already old
    if (next) return run()
    const answered = waiting
    waiting = []
    for (const answer of answered) answer(result)
  }

  const fail = (code: 'LAYOUT_FAILED' | 'TIMEOUT', detail: string) => {
    stop()
    finish({ ok: false, code, detail })
  }

  const start = (): LayoutWorker => {
    const started = startWorker()
    started.onmessage = ({ data }) => {
      if (data.kind === 'fonts_ready') onFontsReady?.()
      else if (data.request === running) finish(data.result)
    }
    started.onerror = (event) => fail('LAYOUT_FAILED', event.message || 'the worker stopped')
    return started
  }

  const run = () => {
    if (!next) return
    worker ??= start()
    running = next.request
    timer = setTimeout(() => fail('TIMEOUT', `no layout after ${TIMEOUT_MS} ms`), TIMEOUT_MS)
    worker.postMessage(next)
    next = undefined
  }

  return {
    layout: (diagram, revision, previous = null) =>
      new Promise((resolve) => {
        request += 1
        next = { request, diagram, revision, previous }
        waiting.push(resolve)
        if (running === undefined) run()
      }),
    close: () => {
      next = undefined
      fail('LAYOUT_FAILED', 'the layout was closed')
    },
  }
}
