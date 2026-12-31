import { FileText } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import type { AssetKey, Component, ComponentPatch, Diagram, ItemId } from '@/ipc'
import type { Geometry } from '@/layout'
import { withKeys } from '@/lib/shortcuts'
import { LIMITS } from '@/lib/text-limits'
import type { Form } from '@/scene/name-rect'
import { togglePins } from '../canvas/arrange'
import { useShownStore } from '../shown-store'
import { ConnectionList } from './connection-list'
import { FormField } from './form-field'
import { GroupChoice } from './group-choice'
import type { Save } from './hooks/use-save'
import { IconField } from './icon-field'
import { Preview } from './preview'
import { TextField } from './text-field'

interface ComponentPanelProps {
  projectId: string
  diagram: Diagram
  component: Component
  geometry: Geometry | null
  save: Save
  onOpen: (connection: ItemId) => void
}

/** Everything that can be changed on one component. */
export function ComponentPanel({
  projectId,
  diagram,
  component,
  geometry,
  save,
  onOpen,
}: ComponentPanelProps) {
  const { id, name, subtitle, icon, form = 'card', note, pin } = component
  const pinId = useId()
  // an illustration without a picture asks for one, and takes its form together with it
  const [asking, setAsking] = useState<'icon' | 'illustration' | null>(null)
  const update = (patch: ComponentPatch) => save([{ op: 'update_component', target: id, patch }])

  const chooseForm = (next: Form) => {
    if (next === 'illustration' && !icon) setAsking('illustration')
    else void update({ form: next })
  }
  const chooseIcon = (next: AssetKey | null) => {
    if (next === (icon ?? null)) return
    void update(asking === 'illustration' ? { form: 'illustration', icon: next } : { icon: next })
  }

  return (
    <>
      <Preview component={component} geometry={geometry} />
      <TextField
        label="Name"
        value={name}
        limit={LIMITS.name}
        isRequired
        onSave={(text) => update({ name: text })}
      />
      <TextField
        label="Subtitle"
        value={subtitle ?? ''}
        limit={LIMITS.subtitle}
        onSave={(text) => update({ subtitle: text || null })}
      />
      <IconField
        projectId={projectId}
        icon={icon}
        isOpen={asking !== null}
        onOpenChange={(isOpen) => setAsking(isOpen ? 'icon' : null)}
        onChoose={chooseIcon}
      />
      <GroupChoice diagram={diagram} selection={[id]} save={save} />
      <FormField value={form} icon={icon} onChoose={chooseForm} />
      <div className="flex h-6 items-center justify-between">
        <label htmlFor={pinId}>Keep in place</label>
        <Switch
          id={pinId}
          title={withKeys('Pin it where it is, or let Horizon place it', 'pin')}
          checked={Boolean(pin)}
          disabled={!geometry?.boxes[id]}
          onCheckedChange={() => geometry && void save(togglePins({ diagram, geometry }, [id]))}
        />
      </div>
      <TextField
        label="Note"
        value={note ?? ''}
        limit={LIMITS.note}
        isLong
        onSave={(text) => update({ note: text || null })}
      />
      <ConnectionList diagram={diagram} id={id} onOpen={onOpen} />
      <Button variant="secondary" onClick={() => useShownStore.setState({ wantedLink: id })}>
        <FileText />
        Show in document
      </Button>
    </>
  )
}
