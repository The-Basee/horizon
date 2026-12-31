import type { Rect } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { SceneText } from './scene-text.tsx'
import type { Theme } from './theme.ts'

/** The lines over the diagram. They take their place from `drawnPicture`, which can measure them. */
export type Heading = { title: string[]; subtitle: string[] }

interface TitleProps {
  heading: Heading
  /** What the diagram and the drawing take. */
  bounds: Rect
  theme: Theme
}

/** The space between the title and the diagram. */
const GAP = 24
export const { title: titleStyle, body: subtitleStyle } = tokens.text

/** What the title adds above the bounds of the diagram: nothing when there is none. */
export function headingHeight({ title, subtitle }: Heading): number {
  const height = title.length * titleStyle.line + subtitle.length * subtitleStyle.line
  return height ? height + GAP : 0
}

/** Above the diagram, aligned with its left side. */
export function Title({ heading, bounds, theme }: TitleProps) {
  const { title, subtitle } = heading
  const top = bounds.y - headingHeight(heading)
  return (
    <g>
      <SceneText lines={title} x={bounds.x} top={top} style={titleStyle} paint={theme.name} />
      <SceneText
        lines={subtitle}
        x={bounds.x}
        top={top + title.length * titleStyle.line}
        style={subtitleStyle}
        paint={theme.caption}
      />
    </g>
  )
}
