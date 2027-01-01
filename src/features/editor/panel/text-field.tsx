import { type FocusEvent, useId, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field } from './field'
import { useField } from './hooks/use-field'

interface TextFieldProps {
  label: string
  value: string
  /** Answers whether it was saved. */
  onSave: (text: string) => Promise<boolean>
  limit: number
  isRequired?: boolean
  /** Shows several lines. */
  isLong?: boolean
}

/** A text of the selected item, saved when the person leaves it or presses Enter. */
export function TextField({
  label,
  value,
  onSave,
  limit,
  isRequired,
  isLong = false,
}: TextFieldProps) {
  const id = useId()
  const element = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const field = useField({ value, save: onSave, limit, isRequired, isLive: true })
  const whole = useRef<HTMLDivElement>(null)
  // the button below belongs to the field: going there does not leave it
  const handleBlur = ({ relatedTarget }: FocusEvent) => {
    if (!whole.current?.contains(relatedTarget)) void field.commit()
  }
  const props = {
    id,
    ref: element,
    'aria-describedby': `${id}-count`,
    onBlur: handleBlur,
    ...field.input,
  }

  return (
    <div ref={whole}>
      <Field label={label} htmlFor={id} detail={<span id={`${id}-count`}>{field.count}</span>}>
        {isLong ? (
          <Textarea {...props} className="max-h-40 border-transparent bg-muted! px-3 md:text-sm" />
        ) : (
          <Input {...props} className="h-8.5 border-transparent bg-muted! px-3" />
        )}
      </Field>
      {/* always there, so that a screen reader says the text when it arrives */}
      <div role="status" className="text-xs">
        {field.changedTo === null ? null : (
          <div className="flex items-center gap-2 pt-1.5">
            <span className="line-clamp-2 min-w-0 flex-1 text-muted-foreground">
              {field.changedTo ? `Changed meanwhile: ${field.changedTo}` : 'Removed meanwhile'}
            </span>
            <Button
              size="xs"
              variant="secondary"
              onBlur={handleBlur}
              // the focus stays in the field, or leaving it would save it
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                element.current?.focus()
                field.reset()
              }}
            >
              Use it
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
