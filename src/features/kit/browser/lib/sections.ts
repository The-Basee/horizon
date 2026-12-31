import type { KitIcon } from '@/ipc'
import { categoryName } from '@/lib/category-name'

export type Section = { title: string; icons: KitIcon[] }

/** Small categories that are read together, in the order of the page. A category that is not here has its own name. */
const TOGETHER: [title: string, categories: string[]][] = [
  ['Databases', ['database']],
  ['Messages and network', ['messaging', 'network', 'payments']],
  ['Languages and frameworks', ['language', 'framework']],
  ['Infrastructure', ['infrastructure', 'platform', 'monitoring', 'code']],
  ['Tools', ['service', 'authentication']],
  ['People', ['people']],
  ['Devices', ['device']],
  ['Buildings', ['building']],
  ['Places', ['place']],
]

/** The icons under the titles of the page. */
export function sectionsOf(icons: KitIcon[]): Section[] {
  const sections = new Map<string, KitIcon[]>(TOGETHER.map(([title]) => [title, []]))
  for (const icon of icons) {
    const category = icon.category ?? 'other'
    const title =
      TOGETHER.find(([, categories]) => categories.includes(category))?.[0] ??
      categoryName(category)
    const section = sections.get(title)
    if (section) section.push(icon)
    else sections.set(title, [icon])
  }
  return [...sections].flatMap(([title, icons]) => (icons.length > 0 ? { title, icons } : []))
}
