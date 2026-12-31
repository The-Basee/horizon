import type { Mark } from '@/ipc'
import tokens from '../../docs/design/tokens.json'
import { markArrowPath, pencilPath } from './mark-path.ts'
import { SceneText } from './scene-text.tsx'
import type { Theme } from './theme.ts'

/** The text that a person writes on the canvas. */
export const MARK_TEXT = { size: 18, line: 24, weight: 500, tracking: 0 }
export const MARK_WIDTH = 2

interface MarkShapeProps {
  mark: Mark
  theme: Theme
}

/** One thing that a person drew, for the canvas and for the export. */
export function MarkShape({ mark: { shape, color }, theme }: MarkShapeProps) {
  const paint = markPaint(color, theme)
  if (shape.type === 'text') {
    const { at, text } = shape
    return (
      <SceneText lines={text.split('\n')} x={at.x} top={at.y} style={MARK_TEXT} paint={paint} />
    )
  }
  const { line, head } =
    shape.type === 'arrow' ? markArrowPath(shape) : { line: pencilPath(shape.points), head: '' }
  return (
    <path
      d={line + head}
      fill="none"
      stroke={paint.color}
      strokeWidth={MARK_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}

/** The neutral colour is the one of the names, so that a drawing is read as well as they are. */
export function markPaint(color: Mark['color'], theme: Theme) {
  return color === 'slate' ? theme.name : { color: tokens.groupColors[color], opacity: 1 }
}
