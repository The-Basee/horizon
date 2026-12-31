import type { Line, Report } from './import-store'

interface ReportTextProps {
  progress: { done: number; total: number } | null
  report: Report | null
}

/** How far the import is, then what it did, with the reason of each refusal. */
export function ReportText({ progress, report }: ReportTextProps) {
  const { added = 0, refused = [], notes = [] } = report ?? {}
  const isEmpty = report && added + refused.length + notes.length === 0
  return (
    // always there, so that a screen reader says the text when it arrives
    <div role="status" className="flex max-h-40 shrink-0 flex-col gap-2 overflow-auto empty:hidden">
      {progress && progress.total > 0 ? (
        <p>
          Adding {progress.done + 1} of {progress.total}…
        </p>
      ) : null}
      {added > 0 ? <p>{added} added to this project</p> : null}
      {isEmpty ? <p className="text-muted-foreground">There is no image here.</p> : null}
      {refused.length > 0 ? (
        <div className="text-destructive">
          <p>{refused.length} could not be added</p>
          <Lines lines={refused} />
        </div>
      ) : null}
      {notes.length > 0 ? (
        <div className="text-muted-foreground">
          <Lines lines={notes} />
        </div>
      ) : null}
    </div>
  )
}

function Lines({ lines }: { lines: Line[] }) {
  return (
    <ul className="wrap-anywhere">
      {lines.map(({ name, text }) => (
        <li key={`${name} ${text}`}>
          {name}: {text}
        </li>
      ))}
    </ul>
  )
}
