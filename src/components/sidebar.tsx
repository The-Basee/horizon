import { cn } from 'cn'
import { Bot, LayoutTemplate, PanelLeft, Shapes, Trash2 } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { IconButton } from '@/components/icon-button'
import { LogoMark } from '@/components/logo-mark'
import { ProjectRow } from '@/components/project-row'
import type { ProjectTileProps } from '@/components/project-tile'
import { SidebarRow } from '@/components/sidebar-row'
import { SidebarSection } from '@/components/sidebar-section'
import { WindowControls } from '@/components/window-controls'
import { isMac } from '@/lib/platform'
import { keysOf } from '@/lib/shortcuts'

/** Where the person can go from the sidebar. */
export type Place = 'home' | 'kit' | 'trash' | 'agents' | { projectId: string }

export type SidebarProject = Pick<ProjectTileProps, 'color' | 'icon'> & {
  id: string
  name: string
  isLinkedToCode: boolean
  editingAgent?: string
}

interface SidebarProps {
  place: Place
  onOpen: (place: Place) => void
  onSearch: () => void
  /** Links a folder of code. Without it, the button is not shown. */
  onLinkFolder?: () => void
  projects?: SidebarProject[]
  /** A count that is not known yet is not shown. */
  counts?: { home?: number; kit?: number; trash?: number }
  /** The last row. Without a state, no agent is connected. */
  agent?: { name: string; state?: string; icon?: ReactNode }
}

/** Below this width the sidebar starts folded, so the page keeps its room. */
const NARROW = '(max-width: 1023px)'

/** Folds when the window becomes narrow and opens when it is wide again. In between, the person decides. */
function useIsFolded() {
  const [isFolded, setIsFolded] = useState(() => matchMedia(NARROW).matches)
  useEffect(() => {
    const narrow = matchMedia(NARROW)
    const handleChange = () => setIsFolded(narrow.matches)
    narrow.addEventListener('change', handleChange)
    return () => narrow.removeEventListener('change', handleChange)
  }, [])
  return [isFolded, setIsFolded] as const
}

export function Sidebar({
  place,
  onOpen,
  onSearch,
  onLinkFolder,
  projects = [],
  counts = {},
  agent,
}: SidebarProps) {
  const [isFolded, setIsFolded] = useIsFolded()

  const sections = [
    {
      title: 'Linked to code',
      projects: projects.filter((project) => project.isLinkedToCode),
      onAdd: onLinkFolder,
    },
    { title: 'On this computer', projects: projects.filter((project) => !project.isLinkedToCode) },
  ].filter((section) => section.projects.length > 0 || section.onAdd)

  return (
    <aside
      data-tauri-drag-region
      data-folded={isFolded || undefined}
      className="group/sidebar flex w-64 shrink-0 flex-col px-2.5 py-3.5 transition-fold data-folded:w-21"
    >
      <div
        data-tauri-drag-region
        className={cn(
          'relative h-6 shrink-0 px-1.5 py-1 transition-fold',
          isMac ? 'group-data-folded/sidebar:h-16' : 'group-data-folded/sidebar:h-10',
        )}
      >
        <WindowControls />
        <IconButton
          icon={PanelLeft}
          label={isFolded ? 'Unfold the sidebar' : 'Fold the sidebar'}
          aria-expanded={!isFolded}
          onClick={() => setIsFolded(!isFolded)}
          className={cn(
            // folded, it is in the middle, on macOS under the buttons of the window
            'absolute -end-0.5 -top-1 transition-fold aria-expanded:not-hover:bg-transparent aria-expanded:not-hover:text-muted-foreground group-data-folded/sidebar:end-4',
            isMac ? 'group-data-folded/sidebar:top-7' : 'group-data-folded/sidebar:top-1',
          )}
        />
      </div>

      <button
        type="button"
        title="Search or run"
        aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
        onClick={onSearch}
        className="mt-2.5 mb-2 flex h-8.5 shrink-0 items-center gap-2.5 overflow-hidden rounded-lg bg-muted px-2.5 text-start outline-hidden transition-fold hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset group-data-folded/sidebar:ps-[23.5px]"
      >
        <LogoMark className="size-[17px]" />
        <span className="min-w-0 flex-1 truncate transition-fold group-data-folded/sidebar:opacity-0">
          Search or run
        </span>
        <span
          aria-hidden
          className="shrink-0 font-medium text-xs transition-fold group-data-folded/sidebar:opacity-0"
        >
          {keysOf('commands')}
        </span>
      </button>

      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col">
        <SidebarRow
          icon={<LayoutTemplate />}
          label="Home"
          meta={counts.home}
          isSelected={place === 'home'}
          onClick={() => onOpen('home')}
        />
        <SidebarRow
          icon={<Shapes />}
          label="Kit"
          meta={counts.kit}
          isSelected={place === 'kit'}
          onClick={() => onOpen('kit')}
        />

        {/* relative: it clips the names a folded sidebar keeps for a screen reader */}
        <div className="relative min-h-0 flex-1 overflow-y-auto">
          {sections.map((section) => (
            <SidebarSection key={section.title} title={section.title} onAdd={section.onAdd}>
              {section.projects.map(({ id, isLinkedToCode: _, ...project }) => (
                <ProjectRow
                  key={id}
                  {...project}
                  isSelected={typeof place === 'object' && place.projectId === id}
                  onClick={() => onOpen({ projectId: id })}
                />
              ))}
            </SidebarSection>
          ))}
        </div>

        {counts.trash !== undefined ? (
          <SidebarRow
            icon={<Trash2 />}
            label="Trash"
            meta={counts.trash}
            isSelected={place === 'trash'}
            onClick={() => onOpen('trash')}
          />
        ) : null}
        {agent ? (
          <SidebarRow
            icon={agent.icon ?? <Bot />}
            label={agent.name}
            meta={agent.state ? <span className="text-sky">{agent.state}</span> : undefined}
            isSelected={place === 'agents'}
            onClick={() => onOpen('agents')}
            className="text-foreground"
          />
        ) : null}
      </nav>
    </aside>
  )
}
