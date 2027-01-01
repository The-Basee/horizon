import type { Component } from '@/ipc'
import type { Rect, TextLines } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { pictureSize } from '../layout/measure.ts'
import { nameRect } from './name-rect.ts'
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

/** A component: its picture with the text under it, without a box. */
export function ComponentShape({
  component,
  rect,
  text,
  icon,
  theme,
  idPrefix,
}: ComponentShapeProps) {
  const { card, text: styles } = tokens
  const size = pictureSize(component, tokens)
  const name = nameRect(size, rect, text)
  const middle = rect.x + rect.w / 2
  return (
    <g>
      <Picture
        icon={icon}
        name={component.name}
        rect={{ x: middle - size / 2, y: name.y - card.gap - size, w: size, h: size }}
        theme={theme}
        idPrefix={idPrefix}
      />
      <SceneText
        lines={text.name}
        x={middle}
        top={name.y}
        style={styles.bodyStrong}
        paint={theme.name}
        isCentered
      />
      <SceneText
        lines={text.subtitle}
        x={middle}
        top={name.y + name.h}
        style={styles.caption}
        paint={theme.subtitle}
        isCentered
      />
    </g>
  )
}
