import { Ban, Import, Shapes } from 'lucide-react'
import { useEffect } from 'react'
import { CommandList } from '@/components/ui/command'
import type { KitHit } from '@/ipc'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { loadAssets, useAssetStore } from '@/stores/asset-store'
import { IconPicture } from './icon-picture'
import { GENERIC, lineOf } from './lines'
import { ResultRow } from './result-row'

interface ResultListProps {
  mode: 'add' | 'choose'
  /** What is typed now, without its subtitle. */
  name: string
  /** The text that `hits` answers. */
  searched: string
  hits: KitHit[]
  isNothingFound: boolean
  /** `null`: a generic component, or no icon. */
  onChoose: (hit: KitHit | null) => void
}

/** The icons that were found, then the generic component when one is added, or after "No icon" when one is chosen. */
export function ResultList({
  mode,
  name,
  searched,
  hits,
  isNothingFound,
  onChoose,
}: ResultListProps) {
  const assets = useAssetStore((state) => state.assets)
  useEffect(() => {
    void loadAssets(hits.map(({ key }) => key))
  }, [hits])
  const generic = lineOf(GENERIC, searched)
  return (
    <CommandList label="Icons" className="max-h-none *:flex *:flex-col *:gap-1.5">
      {mode === 'choose' && !name ? (
        <ResultRow
          key={generic}
          value={generic}
          icon={<Ban />}
          name="No icon"
          onChoose={() => onChoose(null)}
        />
      ) : null}
      {hits.map((hit) => {
        const line = lineOf(hit.key, searched)
        return (
          <ResultRow
            key={line}
            value={line}
            icon={<IconPicture icon={iconOf(assets, hit.key, themes.dark)} />}
            name={hit.name}
            detail={categoryName(hit.category)}
            onChoose={() => onChoose(hit)}
          />
        )
      })}
      {mode === 'add' && name ? (
        <ResultRow
          key={generic}
          value={generic}
          icon={<Shapes />}
          name={`Add "${name}" as a generic component`}
          onChoose={() => onChoose(null)}
        />
      ) : null}
      {isNothingFound ? (
        // the import itself comes with K3.5
        <ResultRow
          value="import icon"
          icon={<Import />}
          name="Import an icon"
          detail="Not available yet"
          isDisabled
        />
      ) : null}
    </CommandList>
  )
}

function categoryName(category: string | null | undefined): string {
  if (!category) return 'Imported'
  return category === 'ai' ? 'AI' : category.charAt(0).toUpperCase() + category.slice(1)
}
