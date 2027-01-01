import { vi } from 'vitest'
import type { Diagram } from '@/ipc'
import type { Geometry, Rect } from '@/layout'
import type { LayoutAnswer, LayoutQuestion } from '@/layout/client'

/** Components in a line, 300 apart, and the groups in a line under them. */
export function lineUp(
  { components = [], connections = [], groups = [] }: Diagram,
  revision: number,
): Geometry {
  const boxes: Record<string, Rect> = Object.fromEntries(
    components.map(({ id }, index) => [id, { x: index * 300, y: 0, w: 184, h: 60 }]),
  )
  return {
    revision,
    bounds: { x: 0, y: 0, w: components.length * 300, h: 60 },
    boxes,
    groups: Object.fromEntries(
      groups.map(({ id }, index) => [
        id,
        {
          frame: { x: index * 300, y: 200, w: 212, h: 110 },
          title: { x: index * 300 + 16, y: 211, w: 180, h: 16 },
        },
      ]),
    ),
    routes: Object.fromEntries(
      connections.map(({ id, from, to }) => {
        const points = [from, to].map((end) => ({ x: boxes[end]?.x ?? 0, y: 30 }))
        return [id, { points }]
      }),
    ),
    text: Object.fromEntries(
      [...components, ...groups].map(({ id, name }) => [
        id,
        { name: [name], subtitle: [], cut: false },
      ]),
    ),
  }
}

/** Replaces the worker of the layout. `asked` holds the revisions, `previous` what the last one stays close to, `isBroken` makes it fail, and `isRough` is a layout made before the fonts. */
export function fakeLayout() {
  const layout = {
    asked: [] as number[],
    previous: null as LayoutQuestion['previous'],
    isBroken: false,
    isRough: false,
  }
  class FakeWorker {
    onmessage: ((event: MessageEvent<LayoutAnswer>) => void) | null = null
    onerror = null
    terminate() {}
    postMessage(question: LayoutQuestion | { elk: MessagePort }) {
      if ('elk' in question) return
      const { request, diagram, revision, previous } = question
      layout.asked.push(revision)
      layout.previous = previous
      const result = layout.isBroken
        ? ({ ok: false, code: 'LAYOUT_FAILED', detail: 'why' } as const)
        : ({ ok: true, geometry: lineUp(diagram, revision), isRough: layout.isRough } as const)
      const data = { kind: 'result', request, result } as const
      queueMicrotask(() => this.onmessage?.(new MessageEvent('message', { data })))
    }
  }
  vi.stubGlobal('Worker', FakeWorker)
  return layout
}
