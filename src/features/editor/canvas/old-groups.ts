import { commands, type Diagram, type ItemId, type Mark, type Placed, type Point } from '@/ipc'
import type { Geometry, Rect } from '@/layout'
import { parentsOf } from '@/layout/tree'
import { closestOn, targetsOf } from '@/scene/attach'
import { reloadDrawing } from '@/stores/drawing-store'
import { arrow, newMark, round } from '../draw/edit'
import type { Picture } from './to-flow'

/** From the corner of a rectangle to its name. */
const INSET = { x: 16, y: 8 }

const cornersOf = ({ x, y, w, h }: Rect) => ({
  start: round({ x, y }),
  end: round({ x: x + w, y: y + h }),
})

/** Each group as a rectangle with its name, and each connection of a group as an arrow. */
export function marksOfGroups({ diagram, geometry }: Picture): Mark[] {
  const { groups = [], connections = [] } = diagram
  const parents = parentsOf(diagram)
  const depth = (id: ItemId) => parents.get(id)?.length ?? 0
  const written = (text: string, at: Point, color: Mark['color'] = 'slate') =>
    newMark({ type: 'text', at: round(at), text }, color)

  const frames = groups
    .toSorted((a, b) => depth(a.id) - depth(b.id))
    .flatMap(({ id, name, color = 'slate' }): Mark[] => {
      const frame = geometry.groups[id]?.frame
      if (!frame) return []
      const shape = { type: 'figure', form: 'rectangle', ...cornersOf(frame), angle: 0 } as const
      // the same id: what held on to the group holds on to its rectangle
      const at = { x: frame.x + INSET.x, y: frame.y + INSET.y }
      return [{ id, color, shape }, written(name, at, color)]
    })

  const targets = targetsOf([], geometry)
  const isGroup = (id: ItemId) => groups.some((group) => group.id === id)
  const arrows = connections
    .filter(({ from, to }) => isGroup(from) || isGroup(to))
    .flatMap(({ id, from, to, kind, label }): Mark[] => {
      const { points = [], label: place } = geometry.routes[id] ?? {}
      const [start, end] = [points[0], points.at(-1)]
      if (!start || !end) return []
      const hold = (item: ItemId, at: Point) => {
        const target = targets.find((one) => one.id === item)
        return target ? closestOn(target, at) : null
      }
      const line = arrow('straight', start, end, kind !== 'relation')
      const ends = { from: hold(from, start), to: hold(to, end) }
      return [
        newMark({ ...line, ...ends }, 'slate'),
        ...(label && place ? [written(label, place.rect)] : []),
      ]
    })
  return [...frames, ...arrows]
}

const placesOf = ({ boxes }: Geometry): Placed[] =>
  Object.entries(boxes).map(([id, box]) => ({ id, at: round(box) }))

/** The same places, without the groups and what was connected to them. */
export function placesWithoutGroups({ diagram, geometry }: Picture): Geometry {
  const isGone = ({ from, to }: { from: ItemId; to: ItemId }) =>
    diagram.groups?.some(({ id }) => id === from || id === to)
  const gone = new Set((diagram.connections ?? []).filter(isGone).map(({ id }) => id))
  const routes = Object.fromEntries(Object.entries(geometry.routes).filter(([id]) => !gone.has(id)))
  return { ...geometry, revision: geometry.revision + 1, groups: {}, routes }
}

/**
 * Older diagrams, templates and Mermaid have groups, and the board has none: they become rectangles that the person
 * can move, and everything stays where it is. The places are saved too: a large diagram does not wait for a second
 * layout, except when they are rough, made before the fonts. The diagram without groups arrives as any other change.
 */
export async function replaceGroups(
  diagramId: string,
  revision: number,
  picture: { diagram: Diagram; geometry: Geometry },
  isRough = false,
): Promise<void> {
  const marks = marksOfGroups(picture)
  const places = placesOf(picture.geometry)
  const geometry = isRough ? null : JSON.stringify(placesWithoutGroups(picture))
  if (await commands.replaceGroups(diagramId, revision, places, marks, geometry)) {
    reloadDrawing(diagramId)
  }
}
