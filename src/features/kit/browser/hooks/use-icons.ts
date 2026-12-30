import { useMemo, useState } from 'react'
import type { KitHit, KitIcon, KitList } from '@/ipc'
import { useKitSearch } from '@/lib/use-kit-search'
import { type Section, sectionsOf } from '../lib/sections'
import type { Tab } from '../pack-switch'

const YOURS: Tab = { id: 'horizon:yours', name: 'Yours' }
const RECENT: Tab = { id: 'horizon:recent', name: 'Recent' }
const MOST_RECENT = 24
/** The most that Rust answers. shortcut: a pack shows its part of the best 100, search inside a pack when they hide it. */
const MOST_RESULTS = 100

const one = (title: string, icons: KitIcon[]): Section[] =>
  icons.length > 0 ? [{ title, icons }] : []

/** The tabs of the page, and what is listed for the open one and the text of the search. */
export function useIcons(list: KitList, projectId: string | null) {
  const [chosenTab, setTab] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [isEverywhere, setIsEverywhere] = useState(false)
  const text = typed.trim()
  const { results: recent, search: readRecent } = useKitSearch('', projectId, MOST_RECENT)
  const { results: found } = useKitSearch(text, projectId, MOST_RESULTS)

  const recentHits = recent?.hits ?? []
  const tabs = [...list.packs, YOURS, ...(recentHits.length > 0 ? [RECENT] : [])]
  const tab = tabs.find(({ id }) => id === chosenTab) ?? tabs[0] ?? YOURS
  // the answer to an older text stays until the new one is there
  const hits = text && found?.text ? found.hits : null

  const byKey = useMemo(() => new Map(list.icons.map((icon) => [icon.key, icon])), [list])
  const browsed = useMemo(
    () =>
      tab.id === YOURS.id
        ? one(
            YOURS.name,
            list.icons.filter(({ pack }) => pack === null),
          )
        : sectionsOf(list.icons.filter(({ pack }) => pack === tab.id)),
    [list, tab.id],
  )
  const sections = useMemo(() => {
    const known = (hits: KitHit[]) => hits.flatMap(({ key }) => byKey.get(key) ?? [])
    const last = known(recent?.hits ?? [])
    if (!hits) return tab.id === RECENT.id ? one(RECENT.name, last) : browsed
    const isInTab = (icon: KitIcon) =>
      tab.id === RECENT.id
        ? last.includes(icon)
        : icon.pack === (tab.id === YOURS.id ? null : tab.id)
    return one(
      'Results',
      known(hits).filter((icon) => isEverywhere || isInTab(icon)),
    )
  }, [hits, recent, byKey, browsed, tab.id, isEverywhere])

  return {
    tabs,
    tab,
    isEverywhere: isEverywhere && text !== '',
    openTab: (id: string) => {
      setTab(id)
      setIsEverywhere(false)
    },
    typed,
    setTyped: (next: string) => {
      setTyped(next)
      // a new search starts in the open tab
      if (next.trim() === '') setIsEverywhere(false)
    },
    searchEverywhere: () => setIsEverywhere(true),
    /** What the sections answer. Empty while browsing. */
    searched: hits ? (found?.text ?? '') : '',
    failure: text ? (found?.failure ?? null) : null,
    sections,
    readRecent,
  }
}
