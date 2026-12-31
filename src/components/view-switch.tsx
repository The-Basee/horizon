import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { View } from '@/ipc'
import { shortcut } from '@/lib/platform'

export const VIEWS: { value: View; label: string }[] = [
  { value: 'document', label: 'Document' },
  { value: 'both', label: 'Both' },
  { value: 'canvas', label: 'Canvas' },
]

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
        const view = VIEWS.find((one) => one.value === value)
        if (view) onSelect(view.value)
      }}
      className="gap-0.5 bg-muted p-[3px]"
    >
      {VIEWS.map(({ value, label }, index) => (
        <ToggleGroupItem
          key={value}
          value={value}
          title={`${label} (${shortcut(String(index + 1))})`}
          size="sm"
          className="rounded-md px-3.5 text-muted-foreground text-sm data-[state=on]:bg-accent data-[state=on]:text-foreground"
        >
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
