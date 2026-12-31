import type { Group, GroupPatch } from '@/ipc'
import styles from '../../../../kit/packs/groups/styles.json'

type GroupStyle = Required<Pick<Group, 'color' | 'border'>> & {
  key: string
  name: string
  icon: string
}

/** The ready styles of the kit. */
export const GROUP_STYLES = styles as GroupStyle[]

/** An icon that no style gives was chosen by the person: it stays. */
const isChosen = (icon: Group['icon']) =>
  Boolean(icon) && !GROUP_STYLES.some((style) => style.icon === icon)

export function styleOf({ icon, color = 'slate', border = 'solid' }: Group) {
  return GROUP_STYLES.find(
    (style) =>
      style.color === color && style.border === border && (style.icon === icon || isChosen(icon)),
  )
}

export function stylePatch({ icon }: Group, style: GroupStyle): GroupPatch {
  const { color, border } = style
  return isChosen(icon) ? { color, border } : { icon: style.icon, color, border }
}
