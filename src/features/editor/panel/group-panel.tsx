import { useState } from 'react'
import type { Group, GroupPatch } from '@/ipc'
import { LIMITS } from '@/lib/text-limits'
import { ChoiceField } from './choice-field'
import { ColorField } from './color-field'
import { DIRECTIONS } from './directions'
import type { Save } from './hooks/use-save'
import { IconField } from './icon-field'
import { TextField } from './text-field'

/** The choice of a group without a direction of its own. */
const SAME = 'same'

interface GroupPanelProps {
  projectId: string
  group: Group
  save: Save
}

export function GroupPanel({ projectId, group, save }: GroupPanelProps) {
  const { id, name, icon, color = 'slate', direction } = group
  const [isChoosing, setIsChoosing] = useState(false)
  const update = (patch: GroupPatch) => save([{ op: 'update_group', target: id, patch }])
  return (
    <>
      <h2 className="font-medium">Group</h2>
      <TextField
        label="Name"
        value={name}
        limit={LIMITS.name}
        isRequired
        onSave={(text) => update({ name: text })}
      />
      <IconField
        projectId={projectId}
        icon={icon}
        isOpen={isChoosing}
        onOpenChange={setIsChoosing}
        onChoose={(next) => {
          if (next !== (icon ?? null)) void update({ icon: next })
        }}
      />
      <ColorField value={color} onChoose={(next) => void update({ color: next })} />
      <ChoiceField
        label="Direction"
        value={direction ?? SAME}
        options={[{ value: SAME, label: 'Same as the diagram' }, ...DIRECTIONS]}
        onChoose={(next) => void update({ direction: next === SAME ? null : next })}
      />
    </>
  )
}
