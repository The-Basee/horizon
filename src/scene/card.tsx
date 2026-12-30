import type { Component } from '@/ipc'
import type { Rect, TextLines } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { type Icon, Picture } from './picture.tsx'
import { SceneText } from './scene-text.tsx'
import type { Theme } from './theme.ts'

export interface ComponentShapeProps {
  component: Component
  rect: Rect
  text: TextLines
  icon: Icon | undefined
  theme: Theme
  idPrefix: string
}

/** How much smaller than the card its shadow is on each side, and how far it falls. */
const SHADOW = { inset: 4, y: 6 }

/** The icon beside the text, in a box. */
export function Card({ component, rect, text, icon, theme, idPrefix }: ComponentShapeProps) {
  const { card, text: styles } = tokens
  const { x, y, w, h } = rect
  const { inset } = SHADOW
  const nameHeight = text.name.length * styles.bodyStrong.line
  const textHeight = nameHeight + text.subtitle.length * styles.caption.line
  // the padding starts inside the border
  const left = x + card.border + card.padding
  const textX = left + card.iconWell + card.gap
  const textTop = y + (h - textHeight) / 2
  const well = {
    x: left,
    y: y + (h - card.iconWell) / 2,
    w: card.iconWell,
    h: card.iconWell,
  }
  return (
    <g>
      <rect
        x={x + inset}
        y={y + inset + SHADOW.y}
        width={w - 2 * inset}
        height={h - 2 * inset}
        rx={card.radius - inset}
        fill={theme.shadow.color}
        fillOpacity={theme.shadow.opacity}
        filter={`url(#${idPrefix}-shadow)`}
      />
      <rect x={x} y={y} width={w} height={h} rx={card.radius} fill={theme.node.color} />
      <rect
        x={x + card.border / 2}
        y={y + card.border / 2}
        width={w - card.border}
        height={h - card.border}
        rx={card.radius - card.border / 2}
        fill={`url(#${idPrefix}-sheen)`}
        stroke={theme.nodeBorder.color}
        strokeOpacity={theme.nodeBorder.opacity}
        strokeWidth={card.border}
      />
      <Picture
        icon={icon}
        name={component.name}
        rect={well}
        iconSize={card.icon}
        theme={theme}
        idPrefix={idPrefix}
      />
      <SceneText
        lines={text.name}
        x={textX}
        top={textTop}
        style={styles.bodyStrong}
        paint={theme.name}
      />
      <SceneText
        lines={text.subtitle}
        x={textX}
        top={textTop + nameHeight}
        style={styles.caption}
        paint={theme.subtitle}
      />
    </g>
  )
}
