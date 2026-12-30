import { cn } from 'cn'
import { LIMITS } from '@/lib/text-limits'
import { useField } from '../panel/hooks/use-field'

interface NameFieldProps {
  name: string
  isCentered: boolean
  onSave: (name: string) => Promise<boolean>
  /** With Enter or Escape, the focus has no place to go to. */
  onDone: (isWithKey: boolean) => void
}

// outside the component: a new function at each render would take the focus back each time
function focusAndSelect(field: HTMLInputElement | null) {
  field?.focus()
  field?.select()
}

/** The name of an item, written on the canvas. It stays open when the new one is refused. */
export function NameField({ name, isCentered, onSave, onDone }: NameFieldProps) {
  const field = useField({
    value: name,
    save: onSave,
    limit: LIMITS.name,
    isRequired: true,
    onDone: () => onDone(true),
  })
  return (
    <>
      <input
        aria-label="Name"
        ref={focusAndSelect}
        {...field.input}
        onBlur={async () => {
          if (await field.commit()) onDone(false)
        }}
        className={cn(
          'nodrag nopan pointer-events-auto size-full rounded-sm bg-popover px-1 font-medium text-sm outline-2 outline-ring',
          isCentered && 'text-center',
        )}
      />
      <div
        role="status"
        className="absolute start-0 top-full mt-1 rounded-sm bg-popover px-1 text-muted-foreground text-xs"
      >
        {field.count ? <p>{field.count}</p> : null}
        {field.changedTo === null ? null : <p>Changed meanwhile: {field.changedTo}</p>}
      </div>
    </>
  )
}
