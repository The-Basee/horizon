import { type Edge, type Node, Position } from '@xyflow/react'
import type { Component, Connection, Diagram, Group } from '@/ipc'
import type { Geometry, Rect, Route, TextLines } from '@/layout'
import { parentsOf } from '@/layout/tree'

/** A diagram and the places of the same revision. */
export type Picture = { diagram: Diagram; geometry: Geometry }

/** What can be drawn on before there is a component. */
export const EMPTY: Picture = {
  diagram: {},
  geometry: {
    revision: 0,
    bounds: { x: 0, y: 0, w: 0, h: 0 },
    boxes: {},
    groups: {},
    routes: {},
    text: {},
  },
}

/** A path of a connection, and how much of it is seen, from 0 to 1. */
export type Arrow = { route: Route; opacity: number }

/** The arrows that were on the screen, by connection. They leave while the new ones arrive, from 0 to 1. */
export type Fade = { arrows: Record<string, Arrow[]>; progress: number }

export type ComponentNode = Node<{ component: Component; size: Rect; text: TextLines }, 'component'>
export type FrameNode = Node<
  { group: Group; place: Geometry['groups'][string]; text: TextLines },
  'frame'
>
export type ConnectionEdge = Edge<
  /** The path of now first, then those that leave. */
  { connection: Connection; arrows: Arrow[] },
  'connection'
>
export type FlowNode = ComponentNode | FrameNode
export type Flow = { nodes: FlowNode[]; edges: ConnectionEdge[] }

/** What is over what, as in `Scene`: frames from outside to inside, arrows, labels, components. */
export const LAYERS = { arrow: 1000, label: 1001, component: 1002 }

/**
 * What React Flow shows. An item that the geometry does not have is left out, and an item that is the
 * same as in `previous` is the same object, so that it is not drawn again.
 */
export function toFlow({ diagram, geometry }: Picture, fade?: Fade, previous?: Flow): Flow {
  const { boxes, groups, routes, text } = geometry
  const parents = parentsOf(diagram)
  const names = new Map(
    [...(diagram.groups ?? []), ...(diagram.components ?? [])].map(({ id, name }) => [id, name]),
  )

  const frames = (diagram.groups ?? []).flatMap((group): FrameNode[] => {
    const place = groups[group.id]
    const lines = text[group.id]
    if (!place || !lines) return []
    const { frame, title } = place
    return [
      {
        ...placed(group.id, frame),
        type: 'frame',
        zIndex: parents.get(group.id)?.length ?? 0,
        ariaRole: 'group',
        ariaLabel: group.name,
        data: {
          group,
          place: {
            frame: { ...frame, x: 0, y: 0 },
            title: { ...title, x: title.x - frame.x, y: title.y - frame.y },
          },
          text: lines,
        },
      },
    ]
  })
  const components = (diagram.components ?? []).flatMap((component): ComponentNode[] => {
    const rect = boxes[component.id]
    const lines = text[component.id]
    if (!rect || !lines) return []
    return [
      {
        ...placed(component.id, rect),
        type: 'component',
        zIndex: LAYERS.component,
        ariaLabel: [component.name, component.subtitle, component.pin && 'pinned']
          .filter(Boolean)
          .join(', '),
        data: { component, size: { ...rect, x: 0, y: 0 }, text: lines },
      },
    ]
  })
  const nodes = [...frames, ...components]
  const shown = new Set(nodes.map(({ id }) => id))
  const edges = (diagram.connections ?? []).flatMap((connection): ConnectionEdge[] => {
    const { id, from, to, label } = connection
    const route = routes[id]
    if (!route || !shown.has(from) || !shown.has(to)) return []
    return [
      {
        id,
        type: 'connection',
        source: from,
        target: to,
        zIndex: LAYERS.arrow,
        ariaLabel: `${names.get(from)} to ${names.get(to)}${label ? `: ${label}` : ''}`,
        data: {
          connection,
          arrows: fade
            ? arriving(route, fade.arrows[id] ?? [], fade.progress)
            : [{ route, opacity: 1 }],
        },
      },
    ]
  })
  return { nodes: keepSame(nodes, previous?.nodes), edges: keepSame(edges, previous?.edges) }
}

/** A path that was already seen goes on from how much of it was. */
function arriving(route: Route, before: Arrow[], progress: number): Arrow[] {
  const seen = before.find((arrow) => isSame(arrow.route, route))?.opacity ?? 0
  const leaving = before.filter((arrow) => !isSame(arrow.route, route))
  return [
    { route, opacity: seen + (1 - seen) * progress },
    ...leaving.map((arrow) => ({ ...arrow, opacity: arrow.opacity * (1 - progress) })),
  ]
}

/** The size and the handles are known, so React Flow shows everything at once and measures after. */
function placed(id: string, { x, y, w, h }: Rect) {
  const middle = { x: w / 2, y: h / 2, width: 1, height: 1, position: Position.Right }
  return {
    id,
    position: { x, y },
    width: w,
    height: h,
    measured: { width: w, height: h },
    handles: [
      { ...middle, type: 'source' as const },
      { ...middle, type: 'target' as const },
    ],
  }
}

function keepSame<Item extends { id: string; data?: unknown }>(
  items: Item[],
  previous: Item[] = [],
): Item[] {
  const before = new Map(previous.map((item) => [item.id, item]))
  return items.map((item) => {
    const old = before.get(item.id)
    if (!old || !isSame(old.data, item.data)) return item
    // what only moves keeps its drawing
    return isSame(old, item) ? old : { ...item, data: old.data }
  })
}

/** Rust and `toFlow` always write the fields in the same order. */
function isSame(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}
