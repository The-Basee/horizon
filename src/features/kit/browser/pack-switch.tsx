import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export type Tab = { id: string; name: string }

interface PackSwitchProps {
  tabs: Tab[]
  /** `null` while a search looks everywhere. */
  selected: string | null
  onSelect: (id: string) => void
}

/** Which icons the page lists: a pack, or those of the project. */
export function PackSwitch({ tabs, selected, onSelect }: PackSwitchProps) {
  return (
    <ToggleGroup
      type="single"
      aria-label="Icons to show"
      value={selected ?? ''}
      // empty when the selected one is pressed again
      onValueChange={(id) => id && onSelect(id)}
      className="max-w-full flex-wrap gap-0.5 bg-muted p-[3px]"
    >
      {tabs.map(({ id, name }) => (
        <ToggleGroupItem
          key={id}
          value={id}
          size="sm"
          className="h-6.5 px-3 text-muted-foreground text-sm data-[state=on]:bg-accent data-[state=on]:text-foreground"
        >
          {name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
