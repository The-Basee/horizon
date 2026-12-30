import { useId } from 'react'
import { Switch } from '@/components/ui/switch'
import type { Diagram } from '@/ipc'
import { LIMITS } from '@/lib/text-limits'
import { ChoiceField } from './choice-field'
import { DIRECTIONS } from './directions'
import type { Save } from './hooks/use-save'
import { TextField } from './text-field'

interface DiagramPanelProps {
  diagram: Diagram
  save: Save
}

/** The diagram itself, when nothing is selected. */
export function DiagramPanel({ diagram, save }: DiagramPanelProps) {
  const { title = '', subtitle, direction = 'LR', show_legend = false } = diagram
  const legendId = useId()
  return (
    <>
      <h2 className="font-medium">Diagram</h2>
      <TextField
        label="Title"
        value={title}
        limit={LIMITS.title}
        onSave={(text) => save([{ op: 'set_diagram', title: text }])}
      />
      <TextField
        label="Subtitle"
        value={subtitle ?? ''}
        limit={LIMITS.subtitle}
        onSave={(text) => save([{ op: 'set_diagram', subtitle: text || null }])}
      />
      <ChoiceField
        label="Direction"
        value={direction}
        options={DIRECTIONS}
        onChoose={(next) => void save([{ op: 'set_diagram', direction: next }])}
      />
      <div className="flex h-6 items-center justify-between">
        <label htmlFor={legendId}>Legend</label>
        <Switch
          id={legendId}
          checked={show_legend}
          onCheckedChange={(next) => void save([{ op: 'set_diagram', show_legend: next }])}
        />
      </div>
    </>
  )
}
