import type { ElkNode } from 'elkjs/lib/elk-api'

export type Elk = { layout: (graph: ElkNode) => Promise<ElkNode> }

type ElkAnswer = { id: number; data?: ElkNode; error?: { message?: string } }

export type ElkWorker = {
  postMessage: (message: object) => void
  onmessage: ((event: MessageEvent<ElkAnswer>) => void) | null
  onerror?: ((event: ErrorEvent) => void) | null
}

/**
 * Talks to `elk-worker.min.js` with its own messages. The client that comes with elkjs would be
 * bundled into our code, and its licence asks for separate, unmodified files.
 */
export function connectElk(worker: ElkWorker): Elk {
  const waiting = new Map<number, (answer: ElkAnswer) => void>()
  let last = 0

  const ask = (message: object) => {
    last += 1
    const id = last
    return new Promise<ElkNode | undefined>((resolve, reject) => {
      waiting.set(id, ({ data, error }) =>
        error ? reject(new Error(error.message ?? 'ELK failed')) : resolve(data),
      )
      worker.postMessage({ ...message, id })
    })
  }

  worker.onmessage = ({ data }) => {
    waiting.get(data.id)?.(data)
    waiting.delete(data.id)
  }
  worker.onerror = ({ message }) => {
    for (const [id, answer] of waiting)
      answer({ id, error: { message: message || 'ELK did not start' } })
    waiting.clear()
  }

  const registered = ask({ cmd: 'register', algorithms: ['layered'] })
  // a failure is reported by the layout that waits for it
  registered.catch(() => {})
  return {
    layout: async (graph) => {
      await registered
      const placed = await ask({ cmd: 'layout', graph, layoutOptions: {}, options: {} })
      if (!placed) throw new Error('ELK gave no layout')
      return placed
    },
  }
}
