interface SuggestionsProps {
  id: string
  options: string[]
  /** The one that Enter takes. */
  active: string | undefined
  onChoose: (option: string) => void
}

/** Under a field that keeps the focus: the arrows and the pointer choose a line. */
export function Suggestions({ id, options, active, onChoose }: SuggestionsProps) {
  return (
    <div
      id={id}
      role="listbox"
      aria-label="Suggestions"
      className="rounded-md border bg-popover p-1 text-foreground text-sm shadow-lg"
    >
      {options.map((option) => (
        // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are those of the field
        <div
          key={option}
          id={`${id}-${option}`}
          role="option"
          tabIndex={-1}
          aria-selected={option === active}
          // the focus stays in the field, or leaving it would save it
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onChoose(option)}
          className="cursor-default rounded-sm px-2 py-0.5 hover:bg-muted aria-selected:bg-accent"
        >
          {option}
        </div>
      ))}
    </div>
  )
}
