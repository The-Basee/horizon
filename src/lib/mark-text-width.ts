import { MARK_TEXT } from '@/scene/mark-shape'

let context: CanvasRenderingContext2D | null | undefined

/** The width of one line in a style of the drawing. */
export function textWidth(text: string, { size, weight }: { size: number; weight: number }) {
  context ??= document.createElement('canvas').getContext('2d')
  // without a canvas, as in a test, every letter is as wide
  if (!context) return text.length * size * 0.6
  context.font = `${weight} ${size}px "Inter Variable", "Noto Sans Arabic", sans-serif`
  return context.measureText(text).width
}

/** The width of one line that a person writes on the canvas. */
export const markTextWidth = (text: string) => textWidth(text, MARK_TEXT)
