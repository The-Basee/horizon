import { useId } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

interface ChoiceProps<Value extends string> {
  label: string
  options: { value: Value; label: string; isDisabled?: boolean; hint?: string }[]
  selected: Value
  onSelect: (value: Value) => void
}

/** One line of choices, with its name above it. */
export function Choice<Value extends string>({
  label,
  options,
  selected,
  onSelect,
}: ChoiceProps<Value>) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="font-medium text-muted-foreground text-xs">
        {label}
      </span>
      <ToggleGroup
        type="single"
        aria-labelledby={id}
        value={selected}
        onValueChange={(value) => {
          // empty when the selected one is pressed again
          const option = options.find((one) => one.value === value)
          if (option) onSelect(option.value)
        }}
        className="w-full gap-0.5 bg-muted p-[3px]"
      >
        {options.map(({ value, label, isDisabled, hint }) => (
          <ToggleGroupItem
            key={value}
            value={value}
            disabled={isDisabled}
            title={hint}
            className="h-6.5 flex-1 rounded-md text-muted-foreground data-[state=on]:bg-accent data-[state=on]:text-foreground"
          >
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}
