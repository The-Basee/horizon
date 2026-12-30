import { Import, Shapes } from 'lucide-react'
import { CommandList } from '@/components/ui/command'
import type { KitHit } from '@/ipc'
import { usePictures } from './hooks/use-pictures'
import { IconPicture } from './icon-picture'
import { GENERIC, lineOf } from './lines'
import { ResultRow } from './result-row'

interface ResultListProps {
  /** What is typed now, without its subtitle. */
  name: string
  /** The text that `hits` answers. */
  searched: string
  hits: KitHit[]
  isNothingFound: boolean
  /** `null`: a generic component. */
  onChoose: (hit: KitHit | null) => void
}

/** The icons that were found, then the generic component, which is always there. */
export function ResultList({ name, searched, hits, isNothingFound, onChoose }: ResultListProps) {
  const pictures = usePictures(hits)
  const generic = lineOf(GENERIC, searched)
  return (
    <CommandList label="Icons" className="max-h-none *:flex *:flex-col *:gap-1.5">
      {hits.map((hit) => {
        const line = lineOf(hit.key, searched)
        return (
          <ResultRow
            key={line}
            value={line}
            icon={<IconPicture asset={pictures[hit.key]} />}
            name={hit.name}
            detail={categoryName(hit.category)}
            onChoose={() => onChoose(hit)}
          />
        )
      })}
      {name ? (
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
