import { cn } from 'cn'
import { type KeyboardEvent, useId, useState } from 'react'
import { useField } from '../panel/hooks/use-field'
import { Suggestions } from './suggestions'

interface NameFieldProps {
  /** What it is, for a screen reader. */
  label: string
  name: string
  limit: number
  isRequired: boolean
  isCentered: boolean
  /** Usual texts, to choose instead of typing. */
  suggestions?: string[]
  onSave: (name: string) => Promise<boolean>
  /** With Enter or Escape, the focus has no place to go to. */
  onDone: (isWithKey: boolean) => void
}

// outside the component: a new function at each render would take the focus back each time
function focusAndSelect(field: HTMLInputElement | null) {
  field?.focus()
  field?.select()
}

/** The name of an item or the label of a connection, written on the canvas. It stays open when the new one is refused. */
export function NameField({
  label,
  name,
  limit,
  isRequired,
  isCentered,
  suggestions = [],
  onSave,
  onDone,
}: NameFieldProps) {
  const field = useField({
    value: name,
    save: onSave,
    limit,
    isRequired,
    onDone: () => onDone(true),
  })
  const listId = useId()
  const [active, setActive] = useState(-1)
  const { value: text } = field.input
  const typed = text.toLowerCase()
  const options = suggestions.filter(
    (option) => option !== text && option.toLowerCase().startsWith(typed),
  )
  const chosen = options[active]

  const choose = async (option: string) => {
    field.write(option)
    if (await field.commit()) onDone(true)
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step && options.length > 0) {
      event.preventDefault()
      // over the first line is the field itself
      setActive(Math.max(-1, Math.min(active + step, options.length - 1)))
    } else if (event.key === 'Enter' && chosen && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void choose(chosen)
    } else void field.input.onKeyDown(event)
  }
  return (
    <>
      <input
        aria-label={label}
        ref={focusAndSelect}
        {...field.input}
        {...(suggestions.length > 0 && {
          role: 'combobox',
          'aria-autocomplete': 'list',
          'aria-expanded': options.length > 0,
          'aria-controls': listId,
          'aria-activedescendant': chosen && `${listId}-${chosen}`,
        })}
        onChange={(event) => {
          setActive(-1)
          field.input.onChange(event)
        }}
        onKeyDown={handleKeyDown}
        onBlur={async () => {
          if (await field.commit()) onDone(false)
        }}
        className={cn(
          'nodrag nopan pointer-events-auto size-full rounded-sm bg-popover px-1 font-medium text-sm outline-2 outline-ring',
          isCentered && 'text-center',
        )}
      />
      <div className="nodrag nopan pointer-events-auto absolute start-0 top-full mt-1">
        <div role="status" className="rounded-sm bg-popover px-1 text-muted-foreground text-xs">
          {field.count ? <p>{field.count}</p> : null}
          {field.changedTo === null ? null : <p>Changed meanwhile: {field.changedTo}</p>}
        </div>
        {options.length > 0 ? (
          <Suggestions id={listId} options={options} active={chosen} onChoose={choose} />
        ) : null}
      </div>
    </>
  )
}
