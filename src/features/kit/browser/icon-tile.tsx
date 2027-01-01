import type { ComponentProps } from 'react'
import { IconPicture } from '@/components/icon-picture'
import type { Icon } from '@/scene/picture'

interface IconTileProps extends Omit<ComponentProps<'div'>, 'role' | 'children'> {
  name: string
  /** `undefined` until it is read. */
  icon: Icon | undefined
  isSelected: boolean
  /** For a drawing with more details than an icon. */
  isLarge: boolean
}

/** An icon of the list. The list has the focus, and says which one is selected. */
export function IconTile({ name, icon, isSelected, isLarge, ...props }: IconTileProps) {
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: the list keeps the focus and names it with aria-activedescendant
    <div
      role="option"
      aria-selected={isSelected}
      title={name}
      data-large={isLarge || undefined}
      className="flex h-22 min-w-0 cursor-default select-none flex-col items-center gap-2.5 rounded-xl border border-transparent bg-glass-panel px-2 pt-4.25 font-medium text-muted-foreground text-xs hover:bg-muted aria-selected:border-dawn aria-selected:bg-accent aria-selected:text-foreground data-large:gap-1 data-large:pt-1.5 [&>:first-child]:size-6.5 data-large:[&>:first-child]:size-13"
      {...props}
    >
      <IconPicture icon={icon} />
      <span className="max-w-full truncate">{name}</span>
    </div>
  )
}
