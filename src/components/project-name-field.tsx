import { cn } from 'cn'
import { useRef } from 'react'

interface ProjectNameFieldProps {
  name: string
  onRename: (name: string) => void
  /** The person finished, with a new name or not. */
  onDone?: () => void
  className?: string
}

// outside the component: a new function at each render would take the focus back each time
function focusAndSelect(field: HTMLInputElement | null) {
  field?.focus()
  field?.select()
}

/** Renames a project in place. Enter or leaving the field saves, Escape or an empty name keeps the old one. */
export function ProjectNameField({ name, onRename, onDone, className }: ProjectNameFieldProps) {
  const isCancelled = useRef(false)

  return (
    <input
      aria-label="Project name"
      defaultValue={name}
      // 80 visible characters is the rule of the core, which counts an emoji as one
      maxLength={320}
      ref={focusAndSelect}
      onKeyDown={(event) => {
        // Enter also ends a word in a Japanese or Chinese keyboard
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape') isCancelled.current = true
        if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur()
      }}
      onBlur={(event) => {
        const next = event.currentTarget.value.trim()
        if (!isCancelled.current && next !== '' && next !== name) onRename(next)
        else event.currentTarget.value = name
        isCancelled.current = false
        onDone?.()
      }}
      className={cn(
        'min-w-0 rounded-sm bg-muted outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    />
  )
}
