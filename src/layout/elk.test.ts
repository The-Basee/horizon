import { expect, it } from 'vitest'
import { connectElk, type ElkWorker } from './elk'

it('fails when the engine does not start', async () => {
  const worker: ElkWorker = { postMessage: () => {}, onmessage: null }

  const placed = connectElk(worker).layout({ id: 'root' })
  worker.onerror?.(new ErrorEvent('error', { message: 'blocked' }))

  await expect(placed).rejects.toThrow('blocked')
})
