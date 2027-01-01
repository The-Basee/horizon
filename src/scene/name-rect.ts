import type { Rect, TextLines } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { GROUP_ICON, GROUP_ICON_GAP } from '../layout/measure.ts'

/** The place of the lines of a name, under a picture of this size. */
export function nameRect(size: number, { x, y, w, h }: Rect, text: TextLines): Rect {
  const { card, text: styles } = tokens
  const nameHeight = text.name.length * styles.bodyStrong.line
  const textHeight = nameHeight + text.subtitle.length * styles.caption.line
  const top = y + (h - size - card.gap - textHeight) / 2
  return { x, y: top + size + card.gap, w, h: nameHeight }
}

/** The place of the name of a group in its title, after its icon. */
export function groupNameRect(title: Rect, hasIcon: boolean): Rect {
  const start = hasIcon ? GROUP_ICON + GROUP_ICON_GAP : 0
  return { ...title, x: title.x + start, w: title.w - start }
}
