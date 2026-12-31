import { ViewportPortal } from '@xyflow/react'
import { useEffect, useRef } from 'react'
import { commands, type ItemId, type Operation } from '@/ipc'
import type { Geometry } from '@/layout'
import { LIMITS } from '@/lib/text-limits'
import { groupNameRect, nameRect } from '@/scene/name-rect'
import { useDiagramStore } from '@/stores/diagram-store'
import { NEW_GROUP } from '../groups/make-group'
import type { Save } from '../panel/hooks/use-save'
import { labelRect } from './label-rect'
import { NameField } from './name-field'
import { suggestLabels } from './suggest-labels'
import { LAYERS } from './to-flow'

/** Narrower than this, on the canvas, a name cannot be typed. */
const LEAST_WIDTH = 120
const PADDING = 4

/** Without the kit, the group has its name and no icon. */
const iconNamed = (name: string) =>
  commands.matchIcons([name]).then(
    (icons) => icons?.[0] ?? null,
    () => null,
  )

interface RenameInPlaceProps {
  geometry: Geometry
  id: ItemId
  save: Save
  onDone: (isWithKey: boolean) => void
}

/** A field over the name of an item or the label of a connection, on the canvas. Inside React Flow, whose places it uses. */
export function RenameInPlace({ geometry, id, save, onDone }: RenameInPlaceProps) {
  // the saved name: the one that is drawn is older while the layout runs
  const diagram = useDiagramStore((state) => state.diagram)
  const component = diagram?.components?.find((item) => item.id === id)
  const group = diagram?.groups?.find((item) => item.id === id)
  const connection = diagram?.connections?.find((item) => item.id === id)
  const isThere = Boolean(component ?? group ?? connection)
  // a new connection is not there yet
  const wasThere = useRef(false)

  useEffect(() => {
    // or the field would come back with the item, after an undo
    if (isThere) wasThere.current = true
    else if (wasThere.current) onDone(false)
  }, [isThere, onDone])

  const { boxes, groups, routes, text } = geometry
  const { [id]: box } = boxes
  const { [id]: lines } = text
  const title = groups[id]?.title
  const form = component?.form ?? 'card'
  const { [id]: route } = routes
  const rect =
    component && box && lines
      ? nameRect(form, box, lines)
      : group && title
        ? groupNameRect(title, Boolean(group.icon))
        : connection && route
          ? labelRect(route)
          : null
  if (!rect) return null

  const { x, y, w, h } = rect
  const change = async (name: string): Promise<Operation> => {
    if (connection) return { op: 'update_connection', target: id, patch: { label: name || null } }
    if (component) return { op: 'update_component', target: id, patch: { name } }
    // the first name of a new group also gives its icon: "Docker", "Client"
    const isNew = group?.name === NEW_GROUP.name && !group.icon
    const icon = isNew ? await iconNamed(name) : null
    return { op: 'update_group', target: id, patch: { name, ...(icon && { icon }) } }
  }
  const isCentered = connection !== undefined || form !== 'card'
  const width = Math.max(LEAST_WIDTH, w) + 2 * PADDING
  return (
    <ViewportPortal>
      <div
        className="absolute"
        style={{
          transform: `translate(${isCentered ? x + (w - width) / 2 : x - PADDING}px, ${y}px)`,
          width,
          height: h,
          zIndex: LAYERS.component + 1,
        }}
      >
        <NameField
          label={connection ? 'Label' : 'Name'}
          name={(connection ? connection.label : (component ?? group)?.name) ?? ''}
          limit={connection ? LIMITS.label : LIMITS.name}
          isRequired={!connection}
          isCentered={isCentered}
          suggestions={connection && diagram ? suggestLabels(diagram, id) : undefined}
          onSave={async (text) => save([await change(text)])}
          onDone={onDone}
        />
      </div>
    </ViewportPortal>
  )
}
