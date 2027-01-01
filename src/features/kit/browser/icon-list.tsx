import { type KeyboardEvent, useEffect, useId, useMemo, useRef } from 'react'
import type { AssetKey, KitIcon } from '@/ipc'
import { formOfPack } from '@/lib/form-of-pack'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { loadAssets, useAssetStore } from '@/stores/asset-store'
import { useWindow } from './hooks/use-window'
import { IconTile } from './icon-tile'
import { columnsIn, GAP, moveTo, place, rowsBetween, spanOf, TILE, TITLE } from './lib/grid'
import type { Section } from './lib/sections'

/** Without a size yet, as in a test, some rows are drawn all the same. */
const SMALLEST_SCREEN = 600

interface IconListProps {
  sections: Section[]
  selected: AssetKey | undefined
  onSelect: (key: AssetKey) => void
  onAdd: (icon: KitIcon) => void
}

/** The icons under their titles. Only the rows on the screen, and one screen more on each side, are in the page. */
export function IconList({ sections, selected, onSelect, onAdd }: IconListProps) {
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const { width, height, top, handleScroll } = useWindow(list)
  const assets = useAssetStore((state) => state.assets)

  const columns = columnsIn(width)
  const placed = useMemo(() => place(sections, columns), [sections, columns])
  const icons = useMemo(() => sections.flatMap((section) => section.icons), [sections])
  const at = icons.findIndex(({ key }) => key === selected)

  const screen = Math.max(height, SMALLEST_SCREEN)
  const shown = placed.map((section) => {
    const { start, end } = rowsBetween(section, columns, top - screen, top + 2 * screen)
    return { ...section, start, seen: section.icons.slice(start * columns, end * columns) }
  })
  const seen = shown.flatMap((section) => section.seen.map(({ key }) => key))
  const seenKeys = seen.join('\n')
  // biome-ignore lint/correctness/useExhaustiveDependencies: `seen` is a new list at each drawing
  useEffect(() => void loadAssets(seen), [seenKeys])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const icon = icons[at]
    if (event.key === 'Enter' && icon) {
      event.preventDefault()
      if (!event.repeat) onAdd(icon)
      return
    }
    const next = moveTo(placed, columns, Math.max(0, at), event.key)
    const key = next === null ? undefined : icons[next]?.key
    if (next === null || key === undefined) return
    event.preventDefault()
    onSelect(key)
    const element = list.current
    if (!element) return
    const span = spanOf(placed, columns, next)
    if (span.top < element.scrollTop) element.scrollTop = span.top
    else if (span.bottom + GAP > element.scrollTop + height) {
      element.scrollTop = span.bottom + GAP - height
    }
    // now, and not with the event that follows: the icon is drawn together with its selection
    handleScroll()
  }

  return (
    <div
      ref={list}
      role="listbox"
      aria-label="Icons"
      tabIndex={0}
      aria-activedescendant={
        at >= 0 && seen.includes(icons[at]?.key ?? '') ? `${id}-${at}` : undefined
      }
      onScroll={handleScroll}
      onKeyDown={handleKeyDown}
      className="min-h-0 flex-1 overflow-y-auto px-4 outline-hidden sm:px-9 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      {shown.map((section) => (
        // biome-ignore lint/a11y/useSemanticElements: a group of options, not of fields
        <div
          key={section.title}
          role="group"
          aria-label={section.title}
          className="relative"
          style={{ height: section.height }}
        >
          <div aria-hidden className="font-medium text-muted-foreground">
            {section.title}
          </div>
          <div
            role="presentation"
            className="absolute inset-x-0 grid"
            style={{
              top: TITLE + section.start * (TILE + GAP),
              gap: GAP,
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}
          >
            {section.seen.map((icon, index) => {
              const position = section.first + section.start * columns + index
              return (
                <IconTile
                  key={icon.key}
                  id={`${id}-${position}`}
                  aria-setsize={icons.length}
                  aria-posinset={position + 1}
                  name={icon.name}
                  icon={iconOf(assets, icon.key, themes.dark)}
                  isSelected={icon.key === selected}
                  isLarge={formOfPack(icon.pack) !== undefined}
                  onClick={() => onSelect(icon.key)}
                  onDoubleClick={() => onAdd(icon)}
                />
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
