import type { Diagram, ItemId } from '@/ipc'
import { ItemIcon } from './item-icon'

interface ConnectionListProps {
  diagram: Diagram
  id: ItemId
  onOpen: (connection: ItemId) => void
}

/** What a component talks to. */
export function ConnectionList({ diagram, id, onOpen }: ConnectionListProps) {
  const items = new Map(
    [...(diagram.groups ?? []), ...(diagram.components ?? [])].map((item) => [item.id, item]),
  )
  const connections = (diagram.connections ?? []).filter(({ from, to }) => from === id || to === id)
  if (connections.length === 0) return null
  return (
    <section className="flex flex-col gap-1">
      <h3 className="font-medium text-muted-foreground text-xs">Connections</h3>
      <ul>
        {connections.map(({ id: connection, from, to, label }) => {
          const other = items.get(from === id ? to : from)
          return (
            <li key={connection}>
              <button
                type="button"
                onClick={() => onOpen(connection)}
                className="-mx-2 flex h-8 w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 text-start outline-hidden hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="size-4 shrink-0">
                  <ItemIcon icon={other?.icon} />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {from === to ? 'To itself' : `${from === id ? 'To' : 'From'} ${other?.name}`}
                </span>{' '}
                {label ? (
                  <span className="max-w-24 shrink-0 truncate font-medium text-muted-foreground text-xs">
                    {label}
                  </span>
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
