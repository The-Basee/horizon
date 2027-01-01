import { Pin } from 'lucide-react'

/** On a pinned component that is selected, has the focus or is under the pointer. An export never shows it. */
export function PinMark({ isSelected }: { isSelected: boolean }) {
  return (
    <span
      aria-hidden
      data-testid="pin-mark"
      data-shown={isSelected}
      className="pointer-events-none absolute -end-2 -top-2 rounded-full border bg-popover p-1 text-foreground opacity-0 data-[shown=true]:opacity-100 [.react-flow\_\_node:focus-visible_&]:opacity-100 [.react-flow\_\_node:hover_&]:opacity-100"
    >
      <Pin className="size-3" />
    </span>
  )
}
