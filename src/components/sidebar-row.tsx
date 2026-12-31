import { cn } from 'cn'
import type { ComponentProps, ReactNode } from 'react'

interface SidebarRowProps extends Omit<ComponentProps<'button'>, 'children'> {
  icon: ReactNode
  label: string
  /** At the end of the row: a count, or a state. */
  meta?: ReactNode
  isSelected?: boolean
}

/** A row of the sidebar. When the sidebar is folded it shows its icon, and its name is there for a screen reader only. */
export function SidebarRow({
  icon,
  label,
  meta,
  isSelected = false,
  className,
  ...props
}: SidebarRowProps) {
  return (
    <button
      type="button"
      title={label}
      aria-current={isSelected ? 'page' : undefined}
      className={cn(
        'flex h-8 w-full shrink-0 items-center gap-2.5 overflow-hidden rounded-control px-2.5 text-start text-muted-foreground outline-hidden transition-fold hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground group-data-folded/sidebar:ps-6 [&_svg]:size-4 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate transition-fold group-data-folded/sidebar:opacity-0">
        {label}
      </span>
      {meta !== undefined ? (
        <span className="shrink-0 font-medium text-xs transition-fold group-data-folded/sidebar:opacity-0">
          {meta}
        </span>
      ) : null}
    </button>
  )
}
