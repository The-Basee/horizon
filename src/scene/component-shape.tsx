import { Card, type ComponentShapeProps } from './card.tsx'
import { IconItem } from './icon-item.tsx'
import { IllustrationItem } from './illustration-item.tsx'

const SHAPES = { card: Card, icon: IconItem, illustration: IllustrationItem }

/** A component in the form it has. */
export function ComponentShape(props: ComponentShapeProps) {
  const Shape = SHAPES[props.component.form ?? 'card']
  return <Shape {...props} />
}
