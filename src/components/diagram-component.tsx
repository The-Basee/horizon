import { cn } from 'cn'
import type { ReactNode } from 'react'

interface DiagramComponentProps {
  name: string
  subtitle?: string
  /** 20 by 20. */
  icon: ReactNode
  /** Dawn: the person selected it. Sky: an agent is editing it. */
  state?: 'default' | 'selected' | 'agent'
  className?: string
}

/** A component of a diagram, shown in the interface. The canvas and the export draw theirs with `src/scene/`. */
export function DiagramComponent({
  name,
  subtitle,
  icon,
  state = 'default',
  className,
}: DiagramComponentProps) {
  return (
    <div
      data-state={state}
      className={cn(
        'flex h-15 w-46 items-center gap-3 rounded-xl border border-input bg-diagram-card p-3 font-medium data-[state=agent]:border-2 data-[state=selected]:border-2 data-[state=agent]:border-sky data-[state=selected]:border-dawn',
        className,
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-icon-well [&>*]:size-5">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm" title={name}>
          {name}
        </span>
        {subtitle ? (
          <span className="truncate text-muted-foreground text-xs" title={subtitle}>
            {subtitle}
          </span>
        ) : null}
      </span>
    </div>
  )
}
