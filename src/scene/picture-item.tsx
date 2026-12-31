import tokens from '../../docs/design/tokens.json'
import type { ComponentShapeProps } from './card.tsx'
import { nameRect, PICTURE_SIZE } from './name-rect.ts'
import { Picture } from './picture.tsx'
import { SceneText } from './scene-text.tsx'

interface PictureItemProps extends ComponentShapeProps {
  form: 'icon' | 'illustration'
}

/** A picture with the text under it, without a box. */
export function PictureItem({
  component,
  rect,
  text,
  icon,
  theme,
  idPrefix,
  form,
}: PictureItemProps) {
  const { card, text: styles } = tokens
  const size = PICTURE_SIZE[form]
  const name = nameRect(form, rect, text)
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
