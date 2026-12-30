import { useId } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { GroupColor } from '@/scene/theme'
import tokens from '../../../../docs/design/tokens.json'
import { Field } from './field'

const COLORS: { color: GroupColor; name: string; fill: string }[] = [
  { color: 'slate', name: 'Slate', fill: tokens.colors.line },
  { color: 'blue', name: 'Blue', fill: tokens.groupColors.blue },
  { color: 'green', name: 'Green', fill: tokens.groupColors.green },
  { color: 'amber', name: 'Amber', fill: tokens.groupColors.amber },
  { color: 'red', name: 'Red', fill: tokens.groupColors.red },
  { color: 'violet', name: 'Violet', fill: tokens.groupColors.violet },
  { color: 'pink', name: 'Pink', fill: tokens.groupColors.pink },
  { color: 'teal', name: 'Teal', fill: tokens.groupColors.teal },
]

interface ColorFieldProps {
  value: GroupColor
  onChoose: (color: GroupColor) => void
}

/** The palette of the groups. The name of the colour is written too. */
export function ColorField({ value, onChoose }: ColorFieldProps) {
  const labelId = useId()
  return (
    <Field
      label="Colour"
      labelId={labelId}
      detail={<span>{COLORS.find(({ color }) => color === value)?.name}</span>}
    >
      <ToggleGroup
        type="single"
        aria-labelledby={labelId}
        value={value}
        onValueChange={(next) => {
          const chosen = COLORS.find(({ color }) => color === next)
          if (chosen) onChoose(chosen.color)
        }}
        className="w-full justify-between"
      >
        {COLORS.map(({ color, name, fill }) => (
          <ToggleGroupItem
            key={color}
            value={color}
            aria-label={name}
            title={name}
            className="size-6 min-w-0 rounded-full p-0 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid focus-visible:outline-offset-4 data-[state=on]:ring-2 data-[state=on]:ring-foreground"
          >
            <span className="size-4 rounded-full" style={{ backgroundColor: fill }} />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  )
}
