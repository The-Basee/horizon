import { ViewportPortal } from '@xyflow/react'
import { useEffect } from 'react'
import type { ItemId } from '@/ipc'
import type { Geometry } from '@/layout'
import { groupNameRect, nameRect } from '@/scene/name-rect'
import { useDiagramStore } from '@/stores/diagram-store'
import type { Save } from '../panel/hooks/use-save'
import { NameField } from './name-field'
import { LAYERS } from './to-flow'

/** Narrower than this, on the canvas, a name cannot be typed. */
const LEAST_WIDTH = 120
const PADDING = 4

interface RenameInPlaceProps {
  geometry: Geometry
  id: ItemId
  save: Save
  onDone: (isWithKey: boolean) => void
}

/** A field over the name of an item, on the canvas. Inside React Flow, whose places it uses. */
export function RenameInPlace({ geometry, id, save, onDone }: RenameInPlaceProps) {
  // the saved name: the one that is drawn is older while the layout runs
  const diagram = useDiagramStore((state) => state.diagram)
  const component = diagram?.components?.find((item) => item.id === id)
  const group = diagram?.groups?.find((item) => item.id === id)
  const item = component ?? group
  const isGone = !item

  useEffect(() => {
    // or the field would come back with the item, after an undo
    if (isGone) onDone(false)
  }, [isGone, onDone])

  const { boxes, groups, text } = geometry
  const { [id]: box } = boxes
  const { [id]: lines } = text
  const title = groups[id]?.title
  const form = component?.form ?? 'card'
  const rect =
    component && box && lines
      ? nameRect(form, box, lines)
      : group && title
        ? groupNameRect(title, Boolean(group.icon))
        : null
  if (!item || !rect) return null

  const { x, y, w, h } = rect
  const isCentered = form !== 'card'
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
          name={item.name}
          isCentered={isCentered}
          onSave={(name) =>
            save([
              { op: component ? 'update_component' : 'update_group', target: id, patch: { name } },
            ])
          }
          onDone={onDone}
        />
      </div>
    </ViewportPortal>
  )
}
