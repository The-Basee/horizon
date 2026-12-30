import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

interface SourcePickerProps {
  count: number
  chosen: number
  onChoose: (index: number) => void
}

/** Which diagram of a Markdown file. */
export function SourcePicker({ count, chosen, onChoose }: SourcePickerProps) {
  return (
    <div className="flex items-center gap-3">
      <span className="shrink-0 text-muted-foreground">This text has {count} diagrams</span>
      <ToggleGroup
        type="single"
        aria-label="Diagram"
        value={String(chosen)}
        // empty when the chosen one is pressed again
        onValueChange={(value) => (value ? onChoose(Number(value)) : undefined)}
        className="flex-wrap gap-0.5"
      >
        {Array.from({ length: count }, (_, index) => String(index)).map((value) => (
          <ToggleGroupItem key={value} value={value} size="sm">
            {Number(value) + 1}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}
