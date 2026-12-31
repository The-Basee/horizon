import { MARK_TEXT } from '@/scene/mark-shape'

let context: CanvasRenderingContext2D | null | undefined

/** The width of one line that a person writes on the canvas. */
export function markTextWidth(text: string): number {
  context ??= document.createElement('canvas').getContext('2d')
  // without a canvas, as in a test, every letter is as wide
  if (!context) return text.length * MARK_TEXT.size * 0.6
  context.font = `${MARK_TEXT.weight} ${MARK_TEXT.size}px "Inter Variable", "Noto Sans Arabic", sans-serif`
  return context.measureText(text).width
}
