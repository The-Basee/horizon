import tokens from '../../docs/design/tokens.json'
import { textWidth } from '../layout/measure.ts'
import type { ComponentShapeProps } from './card.tsx'
import { PictureItem } from './picture-item.tsx'

export function IllustrationItem(props: ComponentShapeProps) {
  return <PictureItem {...props} size={textWidth(tokens)} />
}
