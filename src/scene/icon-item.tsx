import type { ComponentShapeProps } from './card.tsx'
import { PictureItem } from './picture-item.tsx'

export function IconItem(props: ComponentShapeProps) {
  return <PictureItem {...props} form="icon" />
}
