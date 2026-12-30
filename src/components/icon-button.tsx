import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'

interface IconButtonProps
  extends Omit<ComponentProps<typeof Button>, 'children' | 'aria-label' | 'title'> {
  icon: LucideIcon
  /** What it does: the name for a screen reader, and the hint on hover. */
  label: string
  /** For a button that stays on, such as a tool of the canvas. */
  isActive?: boolean
}

export function IconButton({ icon: Icon, label, isActive, ...props }: IconButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={isActive}
      title={label}
      {...props}
    >
      <Icon />
    </Button>
  )
}
