import type { Diagram, ItemId } from '@/ipc'
import type { MeasureText, TextPart } from '../measure.ts'
import {
  boxOf,
  contains,
  crosses,
  enters,
  grow,
  overlaps,
  type Segment,
  segmentsOf,
  sharedLength,
  TOLERANCE,
} from '../shapes.ts'
import { parentsOf } from '../tree.ts'
import type { Geometry, Rect, Route } from '../types.ts'

export type DefectCode =
  | 'MISSING_ITEM'
  | 'COMPONENT_OVERLAP'
  | 'OUTSIDE_GROUP'
  | 'FOREIGN_IN_GROUP'
  | 'ROUTE_THROUGH_COMPONENT'
  | 'ROUTE_TOO_CLOSE'
  | 'ROUTES_ON_TOP'
  | 'LABEL_OVERLAP'
  | 'LABEL_CUT'

export type Defect = { code: DefectCode; items: ItemId[]; at: Rect }

/** Figures to compare two layouts. None of them is a defect. */
export type Metrics = { crossings: number; bends: number; labelsOnArrows: number; area: number }

export type CheckOptions = {
  /** The space an arrow leaves around a component that is not its own, in pixels. */
  clearance?: number
  /** The width of a line of text. Without it, a text wider than its box is not found. */
  measure?: MeasureText
}

const NOWHERE: Rect = { x: 0, y: 0, w: 0, h: 0 }
/** Arrows closer than this look like one. */
const ON_TOP_GAP = 2
/** Arrows may meet over this length. */
const ON_TOP_LENGTH = 8

/** Finds what breaks the five layout rules (guides/general/domain-rules.md). Pure. */
export function checkLayout(
  diagram: Diagram,
  geometry: Geometry,
  options: CheckOptions = {},
): { defects: Defect[]; metrics: Metrics } {
  const defects = [
    ...missingItems(diagram, geometry),
    ...boxDefects(diagram, geometry),
    ...routeDefects(diagram, geometry, options.clearance ?? 8),
    ...labelDefects(geometry),
    ...cutTexts(diagram, geometry, options.measure),
  ]
  return { defects, metrics: metricsOf(geometry) }
}

function missingItems(diagram: Diagram, geometry: Geometry): Defect[] {
  const missing = [
    ...(diagram.components ?? []).filter(({ id }) => !geometry.boxes[id] || !geometry.text[id]),
    ...(diagram.groups ?? []).filter(({ id }) => !geometry.groups[id] || !geometry.text[id]),
    ...(diagram.connections ?? []).filter(({ id, label }) => {
      const route = geometry.routes[id]
      return !route || route.points.length < 2 || (label && !route.label)
    }),
  ]
  return missing.map(({ id }) => ({ code: 'MISSING_ITEM', items: [id], at: NOWHERE }))
}

function boxDefects(diagram: Diagram, geometry: Geometry): Defect[] {
  const defects: Defect[] = []
  const parents = parentsOf(diagram)
  const boxes = Object.entries(geometry.boxes)
  const frames = Object.entries(geometry.groups).map(([id, group]) => [id, group.frame] as const)

  forEachPair(boxes, ([a, boxA], [b, boxB]) => {
    if (overlaps(boxA, boxB)) defects.push({ code: 'COMPONENT_OVERLAP', items: [a, b], at: boxB })
  })
  for (const [id, box] of [...boxes, ...frames]) {
    const parent = parents.get(id)?.[0]
    const frame = parent ? geometry.groups[parent]?.frame : undefined
    if (parent && frame && !contains(frame, box))
      defects.push({ code: 'OUTSIDE_GROUP', items: [id, parent], at: box })
  }
  for (const [id, box] of boxes)
    for (const [group, frame] of frames)
      if (!parents.get(id)?.includes(group) && overlaps(box, frame))
        defects.push({ code: 'FOREIGN_IN_GROUP', items: [id, group], at: box })
  forEachPair(frames, ([a, frameA], [b, frameB]) => {
    const isNested = parents.get(a)?.includes(b) || parents.get(b)?.includes(a)
    if (!isNested && overlaps(frameA, frameB))
      defects.push({ code: 'FOREIGN_IN_GROUP', items: [a, b], at: frameB })
  })
  return defects
}

function routeDefects(diagram: Diagram, geometry: Geometry, clearance: number): Defect[] {
  const defects: Defect[] = []
  const routes = (diagram.connections ?? []).flatMap((connection) => {
    const route = geometry.routes[connection.id]
    return route
      ? [{ ...connection, points: route.points, segments: segmentsOf(route.points) }]
      : []
  })

  for (const { id, from, to, segments } of routes) {
    for (const [other, box] of Object.entries(geometry.boxes)) {
      if (other === from || other === to) continue
      const through = segments.find((segment) => enters(segment, grow(box, -1)))
      const close = segments.find((segment) => enters(segment, grow(box, clearance - TOLERANCE)))
      if (through)
        defects.push({ code: 'ROUTE_THROUGH_COMPONENT', items: [id, other], at: boxOf(through) })
      else if (close)
        defects.push({ code: 'ROUTE_TOO_CLOSE', items: [id, other], at: boxOf(close) })
    }
    // an arrow may cross the frame of a group, not its title
    for (const [group, { title }] of Object.entries(geometry.groups)) {
      const through = segments.find((segment) => enters(segment, grow(title, -1)))
      if (through)
        defects.push({ code: 'ROUTE_THROUGH_COMPONENT', items: [id, group], at: boxOf(through) })
    }
  }
  forEachPair(routes, (a, b) => {
    const endA = a.points.at(-1)
    const endB = b.points.at(-1)
    // arrows from two places that arrive at the very same point are merged on purpose
    if (
      a.from !== b.from &&
      a.to === b.to &&
      endA &&
      endB &&
      endA.x === endB.x &&
      endA.y === endB.y
    )
      return
    const shared = a.segments.find((s) => b.segments.some((t) => isOnTop(s, t)))
    if (shared) defects.push({ code: 'ROUTES_ON_TOP', items: [a.id, b.id], at: boxOf(shared) })
  })
  return defects
}

function isOnTop(s: Segment, t: Segment): boolean {
  return sharedLength(s, t, ON_TOP_GAP) > ON_TOP_LENGTH + TOLERANCE
}

function labelsOf(geometry: Geometry) {
  return Object.entries(geometry.routes).flatMap(([id, { label }]) =>
    label ? [{ id, ...label }] : [],
  )
}

function labelDefects(geometry: Geometry): Defect[] {
  const defects: Defect[] = []
  const labels = labelsOf(geometry)
  const obstacles = [
    ...Object.entries(geometry.boxes),
    ...Object.entries(geometry.groups).map(([id, { title }]) => [id, title] as const),
  ]
  for (const { id, rect } of labels)
    for (const [other, box] of obstacles)
      if (overlaps(rect, box)) defects.push({ code: 'LABEL_OVERLAP', items: [id, other], at: rect })
  forEachPair(labels, (a, b) => {
    if (overlaps(a.rect, b.rect))
      defects.push({ code: 'LABEL_OVERLAP', items: [a.id, b.id], at: b.rect })
  })
  return defects
}

function cutTexts(
  diagram: Diagram,
  geometry: Geometry,
  measure: CheckOptions['measure'],
): Defect[] {
  const isWider = (lines: string[], part: TextPart, width: number) =>
    measure !== undefined && lines.some((line) => measure(line, part) > width + TOLERANCE)
  const texts = new Map(diagram.connections?.map(({ id, label }) => [id, label ?? '']))
  const defects: Defect[] = []

  for (const { id, rect, lines } of labelsOf(geometry)) {
    const isWhole = withoutSpaces(lines.join('')) === withoutSpaces(texts.get(id) ?? '')
    if (!isWhole || !contains(geometry.bounds, rect) || isWider(lines, 'label', rect.w))
      defects.push({ code: 'LABEL_CUT', items: [id], at: rect })
  }
  for (const [id, box] of Object.entries(geometry.boxes)) {
    const text = geometry.text[id]
    if (!text) continue
    if (isWider(text.name, 'name', box.w) || isWider(text.subtitle, 'subtitle', box.w))
      defects.push({ code: 'LABEL_CUT', items: [id], at: box })
  }
  for (const [id, { title }] of Object.entries(geometry.groups))
    if (isWider(geometry.text[id]?.name ?? [], 'title', title.w))
      defects.push({ code: 'LABEL_CUT', items: [id], at: title })
  return defects
}

function withoutSpaces(text: string): string {
  return text.replace(/\s/g, '')
}

function metricsOf(geometry: Geometry): Metrics {
  const routes = Object.entries(geometry.routes).map(([id, route]) => ({
    id,
    segments: segmentsOf(route.points),
  }))
  let crossings = 0
  forEachPair(routes, (a, b) => {
    for (const s of a.segments) crossings += b.segments.filter((t) => crosses(s, t)).length
  })
  const labelsOnArrows = labelsOf(geometry).filter(({ id, rect }) =>
    routes.some(
      (route) => route.id !== id && route.segments.some((s) => enters(s, grow(rect, -1))),
    ),
  ).length
  const { w, h } = geometry.bounds
  return {
    crossings,
    bends: Object.values(geometry.routes).reduce((sum, route) => sum + bendsOf(route), 0),
    labelsOnArrows,
    area: Math.round(w * h),
  }
}

function bendsOf(route: Route): number {
  return Math.max(0, route.points.length - 2)
}

function forEachPair<T>(list: T[], visit: (a: T, b: T) => void): void {
  list.forEach((a, index) => {
    for (const b of list.slice(index + 1)) visit(a, b)
  })
}
