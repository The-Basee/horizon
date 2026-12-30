import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

const VIEWS = ['Document', 'Both', 'Canvas'] as const
export type View = (typeof VIEWS)[number]

interface ViewSwitchProps {
  selected: View
  onSelect: (view: View) => void
}

/** What an open project shows: its document, its diagram, or both. */
export function ViewSwitch({ selected, onSelect }: ViewSwitchProps) {
  return (
    <ToggleGroup
      type="single"
      aria-label="View"
      value={selected}
      onValueChange={(value) => {
        // empty when the selected view is pressed again
        const view = VIEWS.find((name) => name === value)
        if (view) onSelect(view)
      }}
      className="gap-0.5 bg-muted p-[3px]"
    >
      {VIEWS.map((view) => (
        <ToggleGroupItem
          key={view}
          value={view}
          size="sm"
          className="rounded-md px-3.5 text-muted-foreground text-sm data-[state=on]:bg-accent data-[state=on]:text-foreground"
        >
          {view}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
