import tokens from '../../docs/design/tokens.json'
import type { ComponentShapeProps } from './card.tsx'
import { PictureItem } from './picture-item.tsx'

export function IconItem(props: ComponentShapeProps) {
  return <PictureItem {...props} size={tokens.card.iconWell} />
}
