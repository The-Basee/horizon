import type { Component } from '@/ipc'
import type { Rect, TextLines } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { GROUP_ICON, GROUP_ICON_GAP, textWidth } from '../layout/measure.ts'

export type Form = NonNullable<Component['form']>

/** The side of the picture of a component that has no box. */
export const PICTURE_SIZE = { icon: tokens.card.iconWell, illustration: textWidth(tokens) }

/** The place of the lines of a name: beside the icon of a card, or under the picture of the other forms. */
export function nameRect(form: Form, { x, y, w, h }: Rect, text: TextLines): Rect {
  const { card, text: styles } = tokens
  const nameHeight = text.name.length * styles.bodyStrong.line
  const textHeight = nameHeight + text.subtitle.length * styles.caption.line
  if (form === 'card') {
    // the padding starts inside the border
    const start = card.border + card.padding + card.iconWell + card.gap
    return { x: x + start, y: y + (h - textHeight) / 2, w: textWidth(tokens), h: nameHeight }
  }
  const size = PICTURE_SIZE[form]
  const top = y + (h - size - card.gap - textHeight) / 2
  return { x, y: top + size + card.gap, w, h: nameHeight }
}

/** The place of the name of a group in its title, after its icon. */
export function groupNameRect(title: Rect, hasIcon: boolean): Rect {
  const start = hasIcon ? GROUP_ICON + GROUP_ICON_GAP : 0
  return { ...title, x: title.x + start, w: title.w - start }
}
