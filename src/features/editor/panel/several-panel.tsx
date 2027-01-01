import { Group } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Diagram, ItemId } from '@/ipc'
import { withKeys } from '@/lib/shortcuts'
import { FormField } from './form-field'
import { GroupChoice } from './group-choice'
import type { Save } from './hooks/use-save'

interface SeveralPanelProps {
  diagram: Diagram
  selection: ItemId[]
  save: Save
  /** `null` when the items cannot be grouped. */
  onGroup: (() => void) | null
}

/** What several items have in common. */
export function SeveralPanel({ diagram, selection, save, onGroup }: SeveralPanelProps) {
  const components = (diagram.components ?? []).filter(({ id }) => selection.includes(id))
  const hasGroup = diagram.groups?.some(({ id }) => selection.includes(id))
  const [form = null, ...others] = new Set(components.map(({ form = 'card' }) => form))
  return (
    <>
      <h2 className="font-medium">{selection.length} items</h2>
      {components.length > 0 || hasGroup ? (
        <GroupChoice diagram={diagram} selection={selection} save={save} />
      ) : null}
      {components.length > 0 ? (
        <FormField
          value={others.length > 0 ? null : form}
          icon={null}
          onChoose={(next) =>
            void save(
              components
                .filter(({ form = 'card' }) => form !== next)
                .map(({ id }) => ({ op: 'update_component', target: id, patch: { form: next } })),
            )
          }
        />
      ) : null}
      {onGroup ? (
        <Button
          variant="secondary"
          size="sm"
          title={withKeys('Put these items in a new group', 'group')}
          onClick={onGroup}
          className="self-start"
        >
          <Group />
          New group
        </Button>
      ) : null}
    </>
  )
}
