import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { compare } from './compare'

interface CompareDialogProps {
  mine: string
  other: string
}

/** The content of a dialog: two texts side by side, where they are not the same. */
export function CompareDialog({ mine, other }: CompareDialogProps) {
  const found = compare(mine, other)
  const sides = [
    { name: 'Mine', ...found.mine },
    { name: 'The other', ...found.other },
  ]
  return (
    <DialogContent className="sm:max-w-4xl">
      <DialogHeader>
        <DialogTitle>Two versions of arch.md</DialogTitle>
        <DialogDescription>Only the part that is not the same.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-4">
        {sides.map(({ name, line, text }) => (
          <section key={name} aria-label={name} className="flex min-w-0 flex-col gap-1.5">
            <h3 className="font-medium">
              {name}
              <span className="ms-2 text-tertiary-foreground text-xs">from line {line}</span>
            </h3>
            <pre
              // biome-ignore lint/a11y/noNoninteractiveTabindex: a long text is scrolled with the keyboard
              tabIndex={0}
              dir="auto"
              className="max-h-[60vh] flex-1 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-mono text-xs wrap-anywhere"
            >
              {text}
            </pre>
          </section>
        ))}
      </div>
    </DialogContent>
  )
}
