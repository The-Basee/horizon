import type { Diagram, ItemId } from '@/ipc'
import { ChoiceField } from './choice-field'
import type { Save } from './hooks/use-save'
import { groupChoices, groupOf, moveOperations } from './move-to-group'

interface GroupChoiceProps {
  diagram: Diagram
  selection: ItemId[]
  save: Save
}

/** The group that holds the selected items. */
export function GroupChoice({ diagram, selection, save }: GroupChoiceProps) {
  return (
    <ChoiceField
      label="Group"
      value={groupOf(diagram, selection)}
      options={groupChoices(diagram, selection)}
      onChoose={(choice) => void save(moveOperations(diagram, selection, choice))}
    />
  )
}
