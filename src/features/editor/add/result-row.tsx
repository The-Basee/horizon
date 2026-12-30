import type { ReactNode } from 'react'
import { CommandItem, CommandShortcut } from '@/components/ui/command'
import { Kbd } from '@/components/ui/kbd'

interface ResultRowProps {
  value: string
  /** 20 by 20. */
  icon: ReactNode
  name: string
  /** On the right, in small. */
  detail?: string
  isDisabled?: boolean
  onChoose?: () => void
}

/** One line of the box. The chosen one shows the key that adds it. */
export function ResultRow({ value, icon, name, detail, isDisabled, onChoose }: ResultRowProps) {
  return (
    <CommandItem
      value={value}
      disabled={isDisabled}
      onSelect={onChoose}
      className="gap-3 rounded-lg px-2.5 py-2.25 font-medium data-selected:bg-accent"
    >
      <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground [&>*]:size-5">
        {icon}
      </span>
      <span className="wrap-anywhere min-w-0">{name}</span>
      <CommandShortcut className="flex shrink-0 items-center gap-3 tracking-normal group-data-selected/command-item:text-muted-foreground">
        {detail}
        <Kbd aria-hidden className="hidden group-data-selected/command-item:inline-flex">
          ↵
        </Kbd>
      </CommandShortcut>
    </CommandItem>
  )
}
