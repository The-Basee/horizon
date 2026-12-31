import { ArrowLeftRight, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Connection, ConnectionPatch, Diagram } from '@/ipc'
import { LIMITS } from '@/lib/text-limits'
import { ChoiceField } from './choice-field'
import type { Save } from './hooks/use-save'
import { TextField } from './text-field'

const KINDS: { value: NonNullable<Connection['kind']>; label: string }[] = [
  { value: 'request', label: 'Request' },
  { value: 'async', label: 'Async' },
  { value: 'two_way', label: 'Two-way' },
  { value: 'relation', label: 'Relation' },
]

interface ConnectionPanelProps {
  diagram: Diagram
  connection: Connection
  save: Save
  onDeleted: () => void
}

export function ConnectionPanel({ diagram, connection, save, onDeleted }: ConnectionPanelProps) {
  const { id, from, to, kind = 'request', label } = connection
  const items = [...(diagram.groups ?? []), ...(diagram.components ?? [])]
  const nameOf = (end: string) => items.find((item) => item.id === end)?.name
  const update = (patch: ConnectionPatch) => save([{ op: 'update_connection', target: id, patch }])
  return (
    <>
      <h2 className="wrap-anywhere font-medium">
        {nameOf(from)} to {nameOf(to)}
      </h2>
      <TextField
        label="Label"
        value={label ?? ''}
        limit={LIMITS.label}
        onSave={(text) => update({ label: text || null })}
      />
      <ChoiceField
        label="Kind"
        value={kind}
        options={KINDS}
        onChoose={(next) => void update({ kind: next })}
      />
      <div className="flex flex-wrap gap-2">
        {/* a component connected to itself has one direction */}
        {from === to ? null : (
          <Button variant="secondary" size="sm" onClick={() => update({ from: to, to: from })}>
            <ArrowLeftRight />
            Reverse direction
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            if (await save([{ op: 'disconnect', target: id }])) onDeleted()
          }}
        >
          <Trash2 />
          Delete
        </Button>
      </div>
    </>
  )
}
