import { Plus, Shapes } from 'lucide-react'
import { DiagramComponent } from '@/components/diagram-component'
import { IconPicture } from '@/components/icon-picture'
import { Button } from '@/components/ui/button'
import type { KitIcon, KitPack } from '@/ipc'
import { categoryName } from '@/lib/category-name'
import { formOfPack } from '@/lib/form-of-pack'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { useAssetStore } from '@/stores/asset-store'
import type { Added } from './hooks/use-add'
import { licenceName, sourceName } from './lib/origin'

interface IconDetailsProps {
  icon: KitIcon
  /** `undefined` for an icon the person added. */
  pack: KitPack | undefined
  /** The project it can be added to. `null` when none was open. */
  projectName: string | null
  isAdding: boolean
  added: Added | null
  onAdd: () => void
}

/** The selected icon: how it looks, where it comes from, and the button that adds it. */
export function IconDetails({ icon, pack, projectName, isAdding, added, onAdd }: IconDetailsProps) {
  const { key, name, category, source, licence, terms_url } = icon
  const picture = iconOf(
    useAssetStore((state) => state.assets),
    key,
    themes.dark,
  )
  const kind = category ? categoryName(category) : 'Added by you'
  const rows = [
    { label: 'Source', text: sourceName(source), full: source },
    { label: 'License', text: licence && licenceName(licence), full: licence },
    { label: 'Trademark', text: pack?.has_trademarks ? 'Its owner' : null },
    { label: 'Terms', text: terms_url?.replace(/^https?:\/\//, ''), full: terms_url },
  ].filter(({ text }) => text)
  const news = added?.key === key ? added : null

  return (
    <aside
      aria-label="Icon details"
      // in a narrow window, only what adds the icon, under the list
      className="flex w-72 shrink-0 flex-col overflow-y-auto border-s px-6 pt-7 pb-8 max-md:w-full max-md:border-s-0 max-md:border-t max-md:px-4 max-md:py-4 sm:max-md:px-9"
    >
      <div className="flex h-50 shrink-0 items-center justify-center rounded-xl bg-glass-panel text-muted-foreground *:size-24 max-md:hidden">
        {picture ? <IconPicture icon={picture} /> : <Shapes aria-hidden />}
      </div>
      <h2 className="wrap-anywhere mt-5 font-semibold text-2xl max-md:mt-0 max-md:text-base">
        {name}
      </h2>
      <p className="mt-0.5 text-muted-foreground">{kind}</p>
      <Button
        className="mt-5 max-md:mt-3"
        disabled={projectName === null || isAdding}
        onClick={onAdd}
      >
        <Plus />
        <span className="truncate">
          {projectName === null ? 'Add to a diagram' : `Add to ${projectName}`}
        </span>
      </Button>
      {/* always there, so that a screen reader says the text when it arrives */}
      <p
        role="status"
        data-failed={news?.hasFailed || undefined}
        className="wrap-anywhere text-muted-foreground not-empty:mt-2 data-failed:text-destructive"
      >
        {projectName === null ? 'Open a project first.' : news?.text}
      </p>
      {/* an illustration has no card: it is added as the picture above */}
      {formOfPack(icon.pack) ? null : (
        <>
          <h3 className="mt-5 mb-2 font-medium text-muted-foreground text-xs max-md:hidden">
            Shown as
          </h3>
          <DiagramComponent
            name={name}
            subtitle={category ? kind : undefined}
            icon={picture ? <IconPicture icon={picture} /> : <Shapes aria-hidden />}
            hasLightSquare={picture?.hasSquare}
            className="shrink-0 max-md:hidden"
          />
        </>
      )}
      <dl className="mt-5 max-md:hidden">
        {rows.map(({ label, text, full }) => (
          <div key={label} className="flex min-h-9 justify-between gap-4 border-b py-[7.5px]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd title={full ?? undefined} className="wrap-anywhere min-w-0 select-text text-end">
              {text}
            </dd>
          </div>
        ))}
      </dl>
    </aside>
  )
}
