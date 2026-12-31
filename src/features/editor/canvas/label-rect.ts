import type { Rect, Route } from '@/layout'
import tokens from '../../../../docs/design/tokens.json'

/** The place of the label of a connection, or where one is written: the middle of its longest part. */
export function labelRect({ points, label }: Route): Rect | null {
  if (label) return label.rect
  const parts = points.slice(1).map((end, index) => {
    const start = points[index] ?? end
    return { start, end, length: Math.hypot(end.x - start.x, end.y - start.y) }
  })
  const [longest] = parts.sort((a, b) => b.length - a.length)
  if (!longest) return null
  const { start, end } = longest
  const h = tokens.text.bodyStrong.line
  return { x: (start.x + end.x) / 2, y: (start.y + end.y - h) / 2, w: 0, h }
}
