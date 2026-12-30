import type { Point } from '@/ipc'
import type { Size } from './measure.ts'

/** Puts boxes in rows, in their order, about as many rows as columns. */
export function packInRows(sizes: Size[], gap: number): { size: Size; corners: Point[] } {
  const columns = Math.ceil(Math.sqrt(sizes.length))
  const corners: Point[] = []
  let width = 0
  let top = 0
  for (let start = 0; start < sizes.length; start += columns) {
    const row = sizes.slice(start, start + columns)
    let left = 0
    for (const size of row) {
      corners.push({ x: left, y: top })
      left += size.w + gap
    }
    width = Math.max(width, left - gap)
    top += Math.max(...row.map((size) => size.h)) + gap
  }
  return { size: { w: width, h: Math.max(0, top - gap) }, corners }
}
