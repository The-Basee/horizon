import { cn } from 'cn'
import { ChevronDown, Plus } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { IconButton } from '@/components/icon-button'

interface SidebarSectionProps {
  title: string
  /** Adds a project to the section. Without it, the button is not shown. */
  onAdd?: () => void
  children: ReactNode
}

/** Projects under a title that opens and closes them. */
export function SidebarSection({ title, onAdd, children }: SidebarSectionProps) {
  const [isOpen, setIsOpen] = useState(true)

  return (
    <section aria-label={title}>
      <div className="flex items-center gap-1.5 px-2.5 pt-4 pb-1.5 text-muted-foreground group-data-folded/sidebar:justify-center">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-start font-medium text-xs outline-hidden hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring group-data-folded/sidebar:hidden"
        >
          <ChevronDown
            className={cn('size-3 shrink-0 transition-transform', !isOpen && '-rotate-90')}
          />
          {title}
        </button>
        {onAdd ? (
          <IconButton
            icon={Plus}
            label="Link a folder of code"
            size="icon-xs"
            onClick={onAdd}
            className="-my-1 -me-1.25 group-data-folded/sidebar:m-0"
          />
        ) : null}
      </div>
      {/* a folded sidebar has no title to open the section with, so its projects are always there */}
      <div className={cn(!isOpen && 'hidden group-data-folded/sidebar:block')}>{children}</div>
    </section>
  )
}
