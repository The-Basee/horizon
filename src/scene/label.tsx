import type { Route } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { SceneText } from './scene-text.tsx'
import type { Theme } from './theme.ts'

interface LabelProps {
  label: NonNullable<Route['label']>
  theme: Theme
}

/** The text of an arrow, on a small background so that the line does not cross it. */
export function Label({ label: { rect, lines }, theme }: LabelProps) {
  const { labelPaddingY, labelRadius } = tokens.spacing
  return (
    <g>
      <rect
        x={rect.x}
        y={rect.y}
        width={rect.w}
        height={rect.h}
        rx={labelRadius}
        fill={theme.background.color}
      />
      <SceneText
        lines={lines}
        x={rect.x + rect.w / 2}
        top={rect.y + labelPaddingY}
        style={tokens.text.caption}
        paint={theme.caption}
        isCentered
      />
    </g>
  )
}
