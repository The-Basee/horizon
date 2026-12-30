import { cn } from 'cn'
import { Search } from 'lucide-react'
import type { ComponentProps } from 'react'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'

interface SearchFieldProps extends Omit<ComponentProps<'input'>, 'type' | 'placeholder'> {
  /** Shown while the field is empty, and its name for a screen reader. */
  label: string
  /** The shortcut that brings the person here. */
  shortcut?: string
}

export function SearchField({ label, shortcut, className, ...props }: SearchFieldProps) {
  return (
    <InputGroup className={cn('h-8.5 border-transparent bg-muted!', className)}>
      <InputGroupAddon className="ps-3">
        <Search className="size-3.5" />
      </InputGroupAddon>
      <InputGroupInput type="search" aria-label={label} placeholder={label} {...props} />
      {shortcut ? (
        <InputGroupAddon align="inline-end" className="pe-3 text-xs">
          {shortcut}
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  )
}
