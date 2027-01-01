import type { RefObject } from 'react'
import type { ItemId } from '@/ipc'
import { Bubble } from './bubble'
import { usePointed } from './hooks/use-pointed'
import type { Picture } from './to-flow'

interface FullTextProps {
  picture: Picture
  pane: RefObject<HTMLDivElement | null>
  isMoving: boolean
  /** Its name is in a field. */
  renaming: ItemId | null
}

/** The whole name of the item under the pointer or with the focus, when the canvas has no place for it. */
export function FullText({ picture, pane, isMoving, renaming }: FullTextProps) {
  const { diagram, geometry } = picture
  // a pointer that rests on a name that is whole does not hide the one of the keyboard
  const id = usePointed(pane, isMoving).find(
    (id) => id && id !== renaming && geometry.text[id]?.cut,
  )
  if (!id || isMoving) return null
  const component = diagram.components?.find((item) => item.id === id)
  const name = (component ?? diagram.groups?.find((item) => item.id === id))?.name
  // over the title of a group, and not over the whole frame
  const rect = geometry.boxes[id] ?? geometry.groups[id]?.title
  return name && rect ? <Bubble rect={rect} name={name} subtitle={component?.subtitle} /> : null
}
