import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Group, GroupPatch } from '@/ipc'
import { LIMITS } from '@/lib/text-limits'
import { ChoiceField } from './choice-field'
import { ColorField } from './color-field'
import { DIRECTIONS } from './directions'
import { GROUP_STYLES, styleOf, stylePatch } from './group-style'
import type { Save } from './hooks/use-save'
import { IconField } from './icon-field'
import { TextField } from './text-field'

/** The choice of a group without a direction of its own. */
const SAME = 'same'
/** What a group without a ready style shows. */
const CUSTOM = 'custom'
const STYLES = GROUP_STYLES.map(({ key, name }) => ({ value: key, label: name }))

interface GroupPanelProps {
  projectId: string
  group: Group
  save: Save
  onDeleted: () => void
}

export function GroupPanel({ projectId, group, save, onDeleted }: GroupPanelProps) {
  const { id, name, icon, color = 'slate', direction } = group
  const [isChoosing, setIsChoosing] = useState(false)
  const style = styleOf(group)
  const update = (patch: GroupPatch) => save([{ op: 'update_group', target: id, patch }])
  const remove = async (content: 'keep_members' | 'with_content') => {
    if (await save([{ op: 'remove_group', target: id, content }])) onDeleted()
  }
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
      <ChoiceField
        label="Style"
        value={style?.key ?? CUSTOM}
        options={style ? STYLES : [{ value: CUSTOM, label: 'Custom' }, ...STYLES]}
        onChoose={(next) => {
          const chosen = GROUP_STYLES.find(({ key }) => key === next)
          if (chosen) void update(stylePatch(group, chosen))
        }}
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
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          title="What it holds stays (Delete)"
          onClick={() => remove('keep_members')}
        >
          Delete group
        </Button>
        <Button variant="secondary" size="sm" onClick={() => remove('with_content')}>
          Delete with content
        </Button>
      </div>
    </>
  )
}
