import { cn } from 'cn'
import type { LucideIcon } from 'lucide-react'

const COLORS = {
  orange: 'bg-tile-orange',
  blue: 'bg-tile-blue',
  violet: 'bg-tile-violet',
  teal: 'bg-tile-teal',
  gold: 'bg-tile-gold',
}

export interface ProjectTileProps {
  color: keyof typeof COLORS
  icon: LucideIcon
  /** 44 instead of 20: for a project shown on its own. */
  isLarge?: boolean
  className?: string
}

/** The small picture of a project, always beside its name. A small icon has thicker lines, to stay readable. */
export function ProjectTile({ color, icon: Icon, isLarge, className }: ProjectTileProps) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-[30%] text-foreground',
        isLarge ? 'size-11' : 'size-5',
        COLORS[color],
        className,
      )}
    >
      <Icon aria-hidden className={cn('size-3/5', !isLarge && 'stroke-[3.5]')} />
    </span>
  )
}
