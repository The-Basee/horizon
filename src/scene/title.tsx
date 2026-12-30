import type { Diagram } from '@/ipc'
import type { Rect } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { SceneText } from './scene-text.tsx'
import type { Theme } from './theme.ts'

interface TitleProps {
  diagram: Diagram
  bounds: Rect
  theme: Theme
}

/** The space between the title and the diagram. */
const GAP = 24
const { title: titleStyle, body } = tokens.text

/** What the title adds above the bounds of the diagram: nothing when there is none. */
export function titleHeight({ title, subtitle }: Diagram): number {
  const height = (title?.trim() ? titleStyle.line : 0) + (subtitle?.trim() ? body.line : 0)
  return height ? height + GAP : 0
}

/** Above the diagram, aligned with its left side, on one line. Its place joins the geometry in E2.7. */
export function Title({ diagram, bounds, theme }: TitleProps) {
  const title = diagram.title?.trim()
  const subtitle = diagram.subtitle?.trim()
  const top = bounds.y - titleHeight(diagram)
  return (
    <g>
      <SceneText
        lines={title ? [title] : []}
        x={bounds.x}
        top={top}
        style={titleStyle}
        paint={theme.name}
      />
      <SceneText
        lines={subtitle ? [subtitle] : []}
        x={bounds.x}
        top={top + (title ? titleStyle.line : 0)}
        style={body}
        paint={theme.caption}
      />
    </g>
  )
}
