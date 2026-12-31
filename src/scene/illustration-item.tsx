import type { ComponentShapeProps } from './card.tsx'
import { PictureItem } from './picture-item.tsx'

export function IllustrationItem(props: ComponentShapeProps) {
  return <PictureItem {...props} form="illustration" />
}
