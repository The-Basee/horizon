import { Kbd } from '@/components/ui/kbd'
import type { ItemId } from '@/ipc'
import { ItemIcon } from '../panel/item-icon'
import type { Problem } from './parse'
import type { Entry, Plan } from './plan'

interface PreviewProps {
  id: string
  /** `null` while the text has a problem, or the icons are searched. */
  plan: Plan | null
  problem: Problem | null
  /** A problem of a text that is still being written is shown, and not said. */
  isProblemSaid: boolean
  /** Why it was not saved. */
  failure: string | null
  hasManyLines: boolean
  onChoose: (key: string, id: ItemId) => void
}

/** Over the whole bar, so that no tool is under it. What Enter will create, with `+`, and use again, with `=`. It asks which item is meant when names are equal. */
export function Preview(props: PreviewProps) {
  const { id, plan, problem, isProblemSaid, failure, hasManyLines, onChoose } = props
  const where = problem
    ? `${hasManyLines ? `Line ${problem.line}, c` : 'C'}olumn ${problem.column}: ${problem.message}.`
    : null
  const connections = plan?.operations.filter(({ op }) => op === 'connect').length ?? 0
  const detailOf = ({ subtitle, group, isGroup }: Entry) => {
    const holder = plan?.nameOfGroup(group)
    return [isGroup && 'group', subtitle, holder && `in ${holder}`].filter(Boolean).join(', ')
  }
  if (!plan && !where && !failure) return null
  return (
    <div
      id={id}
      className="absolute end-0 bottom-full z-20 mb-2 flex max-h-72 w-79 max-w-[calc(100vw-2rem)] flex-col gap-1 overflow-y-auto rounded-xl border bg-popover p-2 shadow-2xl"
    >
      {failure ? (
        <p role="alert" className="wrap-anywhere px-2.5 py-1 text-destructive">
          {failure}
        </p>
      ) : null}
      {where ? (
        <p role={isProblemSaid ? 'alert' : undefined} className="px-2.5 py-1 text-muted-foreground">
          {where}
        </p>
      ) : null}
      {problem ? null : (
        <>
          <ul>
            {plan?.used.map((entry) => (
              <li key={entry.id} className="flex items-center gap-2.5 px-2.5 py-1">
                <span aria-hidden className="w-2 font-mono text-muted-foreground">
                  {entry.isNew ? '+' : '='}
                </span>
                <span className="sr-only">{entry.isNew ? 'New:' : 'Already there:'}</span>
                <span className="size-4 shrink-0">
                  <ItemIcon icon={entry.icon} />
                </span>
                <span className="min-w-0 truncate font-medium">{entry.name}</span>
                <span className="ms-auto max-w-32 truncate text-muted-foreground text-xs">
                  {detailOf(entry)}
                </span>
              </li>
            ))}
          </ul>
          {plan?.questions.map(({ key, name, candidates, chosen }) => (
            <fieldset key={key} className="flex flex-col gap-0.5 border-t px-1 pt-2">
              <legend className="sr-only">Which {name}?</legend>
              <p aria-hidden className="px-1.5 font-medium">
                Which {name}?
              </p>
              {candidates.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={entry === chosen}
                  onClick={() => onChoose(key, entry.id)}
                  className="flex gap-2 rounded-md px-1.5 py-1 text-start outline-hidden hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-accent"
                >
                  <span className="truncate">{entry.name}</span>
                  <span className="ms-auto max-w-40 truncate text-muted-foreground text-xs">
                    {detailOf(entry) || 'in no group'}
                  </span>
                </button>
              ))}
            </fieldset>
          ))}
          <p className="flex items-center gap-1.5 px-2.5 py-1 font-medium text-muted-foreground text-xs">
            <Kbd>↵</Kbd> Add
            {connections > 0 ? (
              <span className="ms-auto">
                {connections === 1 ? '1 connection' : `${connections} connections`}
              </span>
            ) : null}
          </p>
        </>
      )}
    </div>
  )
}
