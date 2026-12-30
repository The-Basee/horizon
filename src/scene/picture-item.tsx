import tokens from '../../docs/design/tokens.json'
import type { ComponentShapeProps } from './card.tsx'
import { Picture } from './picture.tsx'
import { SceneText } from './scene-text.tsx'

interface PictureItemProps extends ComponentShapeProps {
  /** The side of the picture, a square. */
  size: number
}

/** A picture with the text under it, without a box. */
export function PictureItem({
  component,
  rect: { x, y, w, h },
  text,
  asset,
  theme,
  idPrefix,
  size,
}: PictureItemProps) {
  const { card, text: styles } = tokens
  const nameHeight = text.name.length * styles.bodyStrong.line
  const textHeight = nameHeight + text.subtitle.length * styles.caption.line
  const middle = x + w / 2
  const top = y + (h - size - card.gap - textHeight) / 2
  const textTop = top + size + card.gap
  return (
    <g>
      <Picture
        asset={asset}
        name={component.name}
        rect={{ x: middle - size / 2, y: top, w: size, h: size }}
        theme={theme}
        idPrefix={idPrefix}
      />
      <SceneText
        lines={text.name}
        x={middle}
        top={textTop}
        style={styles.bodyStrong}
        paint={theme.name}
        isCentered
      />
      <SceneText
        lines={text.subtitle}
        x={middle}
        top={textTop + nameHeight}
        style={styles.caption}
        paint={theme.subtitle}
        isCentered
      />
    </g>
  )
}
