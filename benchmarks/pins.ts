// The pin test of docs/decisions/layout-engine.md: three components are moved by hand, 80 pixels or more, and pinned.
import type { Diagram } from '../src/ipc/index.ts'
import { layoutInNode, readBenchmark } from './layout.ts'

/** The five diagrams of the test, and which components move, by their place in the file. */
export const PINNED: Record<string, number[]> = {
  's2-serverless': [0, 3, 6],
  's3-mobile-backend': [0, 3, 7],
  'm2-online-store': [0, 7, 14],
  'm7-clinic-arabic': [0, 5, 10],
  'm9-kubernetes': [0, 9, 18],
}
const MOVES = [
  { x: -120, y: -80 },
  { x: 80, y: 160 },
  { x: 160, y: 120 },
]

/** After the drop, close to the picture before it, and after Tidy up, from nothing. */
export async function layOutPins(name: string) {
  const before = readBenchmark(name)
  const geometry = await layoutInNode(before)
  const moved = (before.components ?? []).flatMap((_, index) => {
    const move = MOVES[(PINNED[name] ?? []).indexOf(index)]
    return move ? [{ index, move }] : []
  })
  const components = before.components?.map((component, index) => {
    const box = geometry.boxes[component.id]
    const move = moved.find((it) => it.index === index)?.move
    if (!box || !move) return component
    const onGrid = (value: number) => Math.round(value / 8) * 8
    return { ...component, pin: { x: onGrid(box.x + move.x), y: onGrid(box.y + move.y) } }
  })
  const diagram: Diagram = { ...before, components }
  const start = performance.now()
  const dropped = await layoutInNode(diagram, 2, { diagram: before, geometry })
  const ms = performance.now() - start
  return { diagram, dropped, tidied: await layoutInNode(diagram, 3), ms }
}
