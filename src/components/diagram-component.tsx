import { cn } from 'cn'
import type { ReactNode } from 'react'

interface DiagramComponentProps {
  name: string
  subtitle?: string
  icon: ReactNode
  /** For an icon that cannot be read on a dark background. */
  hasLightSquare?: boolean
}

/** A component of a diagram, shown in the interface: its picture with its name under it. The canvas and the export draw theirs with `src/scene/`. */
export function DiagramComponent({
  name,
  subtitle,
  icon,
  hasLightSquare = false,
}: DiagramComponentProps) {
  return (
    <div className="flex w-28 flex-col items-center font-medium">
      <span
        className={cn(
          'mb-3 flex size-20 items-center justify-center rounded-2xl [&>*]:size-full',
          hasLightSquare && 'bg-foreground p-2.5',
        )}
      >
        {icon}
      </span>
      <span className="max-w-full truncate text-sm" title={name}>
        {name}
      </span>
      {subtitle ? (
        <span className="max-w-full truncate text-muted-foreground text-xs" title={subtitle}>
          {subtitle}
        </span>
      ) : null}
    </div>
  )
}
