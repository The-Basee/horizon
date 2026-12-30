import { type ReactNode, useId } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { AssetKey } from '@/ipc'
import type { Form } from '@/scene/name-rect'
import { Field } from './field'
import { ItemIcon } from './item-icon'

const FORMS: { form: Form; name: string }[] = [
  { form: 'card', name: 'Card' },
  { form: 'icon', name: 'Icon' },
  { form: 'illustration', name: 'Illustration' },
]

interface FormFieldProps {
  /** `null`: the selected components do not have the same one. */
  value: Form | null
  icon: AssetKey | null | undefined
  onChoose: (form: Form) => void
}

/** The three ways to draw a component, each one as a small picture. */
export function FormField({ value, icon, onChoose }: FormFieldProps) {
  const labelId = useId()
  const pictures: Record<Form, ReactNode> = {
    card: (
      <span className="flex items-center gap-1 rounded-sm border border-muted-foreground px-1.5 py-1.25">
        <span className="size-3">
          <ItemIcon icon={icon} />
        </span>
        <span className="h-0.75 w-4.5 rounded-full bg-muted-foreground" />
      </span>
    ),
    icon: (
      <span className="size-5.5">
        <ItemIcon icon={icon} />
      </span>
    ),
    illustration: (
      <span className="size-7.5">
        <ItemIcon icon={icon} />
      </span>
    ),
  }
  return (
    <Field label="Form" labelId={labelId} detail={value === null ? <span>Mixed</span> : null}>
      <ToggleGroup
        type="single"
        aria-labelledby={labelId}
        value={value ?? ''}
        onValueChange={(next) => {
          // empty when the form it has is pressed again
          const chosen = FORMS.find(({ form }) => form === next)
          if (chosen) onChoose(chosen.form)
        }}
        className="w-full"
      >
        {FORMS.map(({ form, name }) => (
          <ToggleGroupItem
            key={form}
            value={form}
            className="h-19 min-w-0 flex-1 flex-col gap-2 bg-muted px-0 text-muted-foreground text-xs data-[state=on]:bg-accent data-[state=on]:text-foreground"
          >
            {pictures[form]}
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  )
}
