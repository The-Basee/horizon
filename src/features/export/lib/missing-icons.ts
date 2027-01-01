import type { AssetKey, Diagram } from '@/ipc'
import { cut } from '@/lib/cut'

/** More names than this are counted. */
const MOST_NAMES = 3
/** A longer name is cut: it is there to find the item, and the buttons stay in view. */
const LONGEST = 32

const list = new Intl.ListFormat('en')

/** Says which items are drawn with a letter because their icon is not on this computer. `null` when every icon is there. */
export function missingIcons(
  { components = [], groups = [] }: Diagram,
  missing: AssetKey[],
): string | null {
  const without = [...components, ...groups].filter(({ icon }) => icon && missing.includes(icon))
  if (without.length === 0) return null
  // as the canvas counts them: two components can have the same icon
  const count = new Set(without.map(({ icon }) => icon)).size
  // between two marks, a right-to-left name does not change the order of the sentence
  const names = without.map(({ name }) => `\u2068${cut(name, LONGEST)}\u2069`)
  const others = names.length - MOST_NAMES
  const shown = others > 0 ? [...names.slice(0, MOST_NAMES), `${others} more`] : names
  return `${count} ${count === 1 ? 'icon is' : 'icons are'} missing: ${list.format(shown)}.`
}
