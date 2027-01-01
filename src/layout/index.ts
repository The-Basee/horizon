// the engine itself, as its own file and unmodified: its licence asks for it
import elkUrl from 'elkjs/lib/elk-worker.min.js?url'
import { createClient, type LayoutClient, type LayoutWorker } from './client.ts'

export type { LayoutClient, LayoutResult } from './client.ts'
export type { Geometry, Rect, Route, TextLines } from './types.ts'

/** The layout of one diagram on screen, in its own worker. Close it with the diagram. */
export function createLayout(options: { onFontsReady?: () => void } = {}): LayoutClient {
  return createClient({ ...options, startWorker })
}

/**
 * Our worker, and the one of ELK, joined by a channel. The page starts both: on Windows, a worker that another worker
 * starts does not find its file.
 */
function startWorker(): LayoutWorker {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const elk = new Worker(elkUrl)
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = ({ data }) => elk.postMessage(data)
  elk.onmessage = ({ data }) => port1.postMessage(data)
  elk.onerror = (event) => worker.onerror?.(event)
  worker.postMessage({ elk: port2 }, [port2])

  const stop = worker.terminate.bind(worker)
  worker.terminate = () => {
    port1.close()
    elk.terminate()
    stop()
  }
  return worker
}
