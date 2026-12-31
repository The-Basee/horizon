import { ChevronDown } from 'lucide-react'
import { useId } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { AssetKey } from '@/ipc'
import { SearchBox } from '../add/search-box'
import { Field } from './field'
import { ItemIcon } from './item-icon'

interface IconFieldProps {
  projectId: string
  icon: AssetKey | null | undefined
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** `null`: no icon. */
  onChoose: (icon: AssetKey | null) => void
}

/** The icon of the selected item, and the search that changes it. */
export function IconField({ projectId, icon, isOpen, onOpenChange, onChoose }: IconFieldProps) {
  const id = useId()
  return (
    <Field label="Icon" htmlFor={id}>
      <Popover open={isOpen} onOpenChange={onOpenChange}>
        <PopoverTrigger
          id={id}
          className="flex h-8.5 items-center gap-2 rounded-lg bg-muted px-3 outline-hidden focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="size-4 shrink-0">
            <ItemIcon icon={icon} />
          </span>
          <span className="flex-1 text-start">{icon ? 'Change icon' : 'Choose an icon'}</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent
          aria-label="Choose an icon"
          side="left"
          align="start"
          sideOffset={28}
          collisionPadding={16}
          // gone at once: a box that fades out still takes the keys
          className="data-closed:animate-none! w-79 rounded-xl border p-0 shadow-2xl ring-0"
        >
          <SearchBox
            mode="choose"
            label="Choose an icon"
            placeholder="Search an icon: PostgreSQL, queue…"
            projectId={projectId}
            onChoose={async ({ hit }) => onChoose(hit?.key ?? null)}
            onClose={() => onOpenChange(false)}
          />
        </PopoverContent>
      </Popover>
    </Field>
  )
}
