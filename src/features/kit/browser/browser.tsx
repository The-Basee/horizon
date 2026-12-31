import { cn } from 'cn'
import { Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SearchField } from '@/components/search-field'
import { Button } from '@/components/ui/button'
import type { AssetKey, KitList, ProjectSummary } from '@/ipc'
import { isShortcut } from '@/lib/shortcuts'
import { CloudDialog } from '../cloud/cloud-dialog'
import { useDroppedFiles } from '../import/hooks/use-dropped-files'
import { importFiles, openImport } from '../import/import-store'
import { useAdd } from './hooks/use-add'
import { useIcons } from './hooks/use-icons'
import { IconDetails } from './icon-details'
import { IconList } from './icon-list'
import { Nothing } from './nothing'
import { PackSwitch } from './pack-switch'

/** The id that the kit gives to the pack of the clouds. */
const CLOUDS = 'clouds'

interface BrowserProps {
  list: KitList
  project: ProjectSummary | null
}

/** The icons, their search, and the details of the selected one. */
export function Browser({ list, project }: BrowserProps) {
  const icons = useIcons(list, project?.id ?? null)
  const { add, added, isAdding } = useAdd(project, () => void icons.readRecent())
  const [selectedKey, setSelectedKey] = useState<AssetKey | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const page = useRef<HTMLDivElement>(null)

  const [isOver, setIsOver] = useState(false)
  const [isAddingClouds, setIsAddingClouds] = useState(false)
  useDroppedFiles(page, {
    onOver: (under) => setIsOver(under !== null && project !== null),
    onDrop: (files) => {
      if (!project) return
      openImport(project.id)
      void importFiles(project.id, files)
    },
  })

  const { sections, searched, tab } = icons
  const shown = sections.flatMap((section) => section.icons)
  const selected = shown.find(({ key }) => key === selectedKey) ?? shown[0]
  const isCloudTab = tab.id === CLOUDS
  const count = shown.length === 1 ? '1 icon' : `${shown.length} icons`

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { target } = event
      if (event.defaultPrevented || !isShortcut(event, 'searchKit')) return
      if (target instanceof Element && target.closest('input, [role=dialog], [role=menu]')) return
      // or it is typed in the field
      event.preventDefault()
      search.current?.focus()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <div ref={page} className={cn('flex h-full max-md:flex-col', isOver && 'bg-accent')}>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-3 px-4 pt-5 sm:px-9 sm:pt-7">
          <h1 className="flex-1 font-semibold text-2xl">Kit</h1>
          <SearchField
            ref={search}
            label="Search"
            shortcut="/"
            aria-keyshortcuts="/"
            value={icons.typed}
            onChange={({ target }) => icons.setTyped(target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowDown') return
              event.preventDefault()
              page.current?.querySelector<HTMLElement>('[role=listbox]')?.focus()
            }}
            className="h-8 w-60 min-w-0"
          />
          <Button
            variant="secondary"
            disabled={project === null}
            title={project === null ? 'Open a project first' : undefined}
            onClick={() => project && openImport(project.id)}
          >
            <Upload />
            Import
          </Button>
        </header>
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-5 pb-6 sm:px-9">
          <PackSwitch
            tabs={icons.tabs}
            selected={icons.isEverywhere ? null : tab.id}
            onSelect={icons.openTab}
          />
          {isCloudTab && shown.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => setIsAddingClouds(true)}>
              Official packs
            </Button>
          ) : null}
        </div>
        <p role="status" className="sr-only">
          {searched && !icons.failure ? count : null}
        </p>
        {icons.failure ? (
          <p role="alert" className="px-9 text-destructive">
            {icons.failure}
          </p>
        ) : shown.length > 0 ? (
          <IconList
            // another list starts from its top
            key={`${tab.id} ${icons.isEverywhere} ${searched}`}
            sections={sections}
            selected={selected?.key}
            onSelect={setSelectedKey}
            onAdd={add}
          />
        ) : (
          <Nothing
            searched={searched}
            tabName={tab.name}
            hasProject={project !== null}
            onOpenClouds={isCloudTab ? () => setIsAddingClouds(true) : undefined}
            onSearchEverywhere={
              icons.isEverywhere
                ? undefined
                : () => {
                    icons.searchEverywhere()
                    // the button that had the focus leaves
                    search.current?.focus()
                  }
            }
          />
        )}
      </div>
      {selected ? (
        <IconDetails
          icon={selected}
          pack={list.packs.find(({ id }) => id === selected.pack)}
          projectName={project?.name ?? null}
          isAdding={isAdding}
          added={added}
          onAdd={() => void add(selected)}
        />
      ) : (
        // the search stays where it is
        <div className="w-72 shrink-0 border-s max-md:hidden" />
      )}
      {isAddingClouds ? (
        <CloudDialog projectId={project?.id ?? null} onClose={() => setIsAddingClouds(false)} />
      ) : null}
    </div>
  )
}
