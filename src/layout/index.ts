import { createClient, type LayoutClient } from './client.ts'

export type { LayoutClient, LayoutResult } from './client.ts'
export type { Geometry, Rect, Route, TextLines } from './types.ts'

/** The layout of one diagram on screen, in its own worker. Close it with the diagram. */
export function createLayout(options: { onFontsReady?: () => void } = {}): LayoutClient {
  return createClient({
    ...options,
    startWorker: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  })
}
