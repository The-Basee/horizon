import type { Diagram, ItemId, Mark } from '@/ipc'
import type { Geometry } from '@/layout'
import { parentsOf } from '@/layout/tree'
import { union } from '@/scene/mark-bounds'
import type { Heading } from '@/scene/title'

export type Drawn = { diagram: Diagram; geometry: Geometry; marks: Mark[]; heading?: Heading }

const NOWHERE = { x: 0, y: 0, w: 0, h: 0 }

/**
 * Only what was chosen: items with what they hold, the connections between them and the groups around
 * them, and marks. Nothing moves: only `bounds` changes. `leftOut` counts the connections that lose an end.
 */
export function crop({ diagram, geometry, marks }: Drawn, chosen: string[]) {
  const { groups = [], components = [], connections = [] } = diagram
  const parents = parentsOf(diagram)
  const isInside = (id: ItemId) =>
    chosen.includes(id) || (parents.get(id) ?? []).some((parent) => chosen.includes(parent))
  const inside = [...groups, ...components].map(({ id }) => id).filter(isInside)
  const shown = new Set(inside.flatMap((id) => [id, ...(parents.get(id) ?? [])]))

  const kept = connections.filter(({ from, to }) => shown.has(from) && shown.has(to))
  const rects = [
    ...[...shown].flatMap((id) => geometry.boxes[id] ?? geometry.groups[id]?.frame ?? []),
    ...kept.flatMap(({ id }) => {
      const { points = [], label } = geometry.routes[id] ?? {}
      return [...points.map((point) => ({ ...point, w: 0, h: 0 })), ...(label ? [label.rect] : [])]
    }),
  ]
  return {
    diagram: {
      ...diagram,
      groups: groups.filter(({ id }) => shown.has(id)),
      components: components.filter(({ id }) => shown.has(id)),
      connections: kept,
    },
    geometry: { ...geometry, bounds: union(rects) ?? NOWHERE },
    // an arrow that a person drew between two items is a connection too
    marks: marks.filter(
      ({ id, shape }) =>
        chosen.includes(id) ||
        (shape.type === 'arrow' &&
          shape.from &&
          shape.to &&
          shown.has(shape.from.id) &&
          shown.has(shape.to.id)),
    ),
    leftOut: connections.filter(
      (one) => !kept.includes(one) && isInside(one.from) !== isInside(one.to),
    ).length,
  }
}

export const isBlank = ({ diagram, marks }: Pick<Drawn, 'diagram' | 'marks'>) =>
  !diagram.components?.length && !diagram.groups?.length && marks.length === 0
