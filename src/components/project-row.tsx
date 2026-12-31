import { cn } from 'cn'
import type { ComponentProps } from 'react'
import working from '@/assets/working.svg'
import { ProjectTile, type ProjectTileProps } from '@/components/project-tile'

interface ProjectRowProps
  extends Omit<ComponentProps<'button'>, 'children' | 'color'>,
    Pick<ProjectTileProps, 'color' | 'icon'> {
  name: string
  /** The name of the agent that is editing the project now. */
  editingAgent?: string
  isSelected?: boolean
}

/** A project in the sidebar. */
export function ProjectRow({
  name,
  color,
  icon,
  editingAgent,
  isSelected = false,
  className,
  ...props
}: ProjectRowProps) {
  return (
    <button
      type="button"
      title={name}
      aria-label={editingAgent && `${name}, ${editingAgent} is editing`}
      aria-current={isSelected ? 'page' : undefined}
      className={cn(
        'flex h-8 w-full shrink-0 items-center gap-[7px] overflow-hidden rounded-lg px-2.5 text-start font-medium outline-hidden transition-fold hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:bg-accent',
        // folded, the tile is in the middle, or leaves room for the sign of the agent
        editingAgent ? 'group-data-folded/sidebar:ps-3' : 'group-data-folded/sidebar:ps-5.5',
        className,
      )}
      {...props}
    >
      <ProjectTile color={color} icon={icon} />
      <span className="min-w-0 flex-1 truncate transition-fold group-data-folded/sidebar:opacity-0">
        {name}
      </span>
      {editingAgent ? (
        <>
          <span className="max-w-1/2 shrink-0 truncate text-muted-foreground text-xs group-data-folded/sidebar:sr-only">
            {editingAgent}
          </span>
          <span className="relative size-3 shrink-0 animate-spin">
            <img src={working} alt="" className="absolute inset-x-0 bottom-0" />
          </span>
        </>
      ) : null}
    </button>
  )
}
