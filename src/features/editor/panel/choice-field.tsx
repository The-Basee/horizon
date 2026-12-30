import { useId } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Field } from './field'

interface ChoiceFieldProps<Value extends string> {
  label: string
  /** `null`: the selected items do not have the same one. */
  value: Value | null
  options: { value: Value; label: string }[]
  onChoose: (value: Value) => void
}

export function ChoiceField<Value extends string>({
  label,
  value,
  options,
  onChoose,
}: ChoiceFieldProps<Value>) {
  const id = useId()
  return (
    <Field label={label} htmlFor={id}>
      <Select
        value={value ?? ''}
        onValueChange={(next) => {
          const option = options.find((option) => option.value === next)
          if (option) onChoose(option.value)
        }}
      >
        <SelectTrigger
          id={id}
          className="h-8.5! w-full border-transparent bg-muted! px-3 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"
        >
          <SelectValue placeholder="Mixed" />
        </SelectTrigger>
        <SelectContent position="popper" className="w-(--radix-select-trigger-width) p-1">
          {options.map(({ value, label }) => (
            <SelectItem key={value} value={value} className="wrap-anywhere">
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}
