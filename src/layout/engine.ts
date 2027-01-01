import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api'
import type { Connection, Diagram, ItemId, Point } from '@/ipc'
import type { Placed as Drawn } from './changes.ts'
import { checkLayout } from './check/check-layout.ts'
import type { Elk } from './elk.ts'
import { type Attempt, overlay, placeChange, shiftedRoute } from './incremental.ts'
import type { MeasureText, Size, Sizes, Tokens } from './measure.ts'
import { measureDiagram } from './measure.ts'
import { isImpossible } from './pin-conflicts.ts'
import { placePins } from './pins.ts'
import { reroute } from './reroute.ts'
import { packInRows } from './rows.ts'
import { enters, segmentsOf, union } from './shapes.ts'
import { directionIn, parentsOf } from './tree.ts'
import type { Geometry, Rect, Route } from './types.ts'

/** The space between an arrow and what it passes, and between two arrows. */
const ARROW_CLEARANCE = 16
const ARROW_GAP = 12
/** The least space between the ends of two arrows on one side: a box grows to have it. */
const END_GAP = 10
/** The space between a label and its arrow's neighbours. */
const LABEL_GAP = 4
const ROOT = 'root'

export type EngineOptions = {
  revision: number
  elk: Elk
  measure: MeasureText
  tokens: Tokens
  /** The diagram as it was drawn before. Without it, everything is placed again. */
  previous?: Drawn | null
}

/**
 * Places a diagram. Close to `previous`, so that what the person knows stays where it is, unless the change is
 * large or leaves a defect. The same input gives the same geometry, whatever the order of the items.
 */
export async function placeDiagram(diagram: Diagram, options: EngineOptions): Promise<Geometry> {
  const { measure, tokens, previous, revision } = options
  const next = measureDiagram(diagram, measure, tokens)
  if (!previous) return placeAll(diagram, next, options)
  const before = measureDiagram(previous.diagram, measure, tokens)
  const kept = placeChange(previous, diagram, { revision, tokens, sizes: { before, next } })
  if (kept?.defects === 0) return kept.geometry
  // a whole layout cannot do better, and would move everything
  if (kept && isImpossible(diagram, kept.geometry, tokens)) return kept.geometry
  const placed = await placeAll(diagram, next, options)
  const isFree = !diagram.components?.some(({ pin }) => pin)
  const whole = isFree ? overlay(previous.geometry, placed) : placed
  return kept && checkLayout(diagram, whole).defects.length >= kept.defects ? kept.geometry : whole
}

/** Places a whole diagram around what the person placed. */
async function placeAll(
  diagram: Diagram,
  sizes: Sizes,
  { revision, elk, tokens }: EngineOptions,
): Promise<Geometry> {
  // From top to bottom, an arrow can enter a group through its title. The members of that group move
  // to the right of the title. Each turn adds a group, so this ends.
  const besideTitle = new Set<ItemId>()
  const parts = partsOf(diagram)
  while (true) {
    const part = await placePart(ROOT, parts, { diagram, sizes, tokens, elk, besideTitle })
    const geometry = geometryOf(diagram, part, { sizes, tokens, revision })
    const crossed = titlesCrossed(geometry).filter((id) => !besideTitle.has(id))
    if (crossed.length === 0) return placeAround(diagram, geometry, sizes, tokens)
    for (const id of crossed) besideTitle.add(id)
  }
}

/**
 * Puts back what the person placed, and only pushes what is in the way. First with the rest moved with the pins as a
 * whole, then with the rest where ELK put it, then with each one beside what it is connected to: the first way
 * without a defect, or the best one.
 */
function placeAround(
  diagram: Diagram,
  automatic: Geometry,
  sizes: Sizes,
  tokens: Tokens,
): Geometry {
  const pins = (diagram.components ?? []).flatMap(({ id, pin }) => {
    const box = automatic.boxes[id]
    return pin && box ? [[id, { ...box, ...pin }] as const] : []
  })
  if (pins.length === 0) return automatic
  const options = {
    revision: automatic.revision,
    tokens,
    sizes: { before: sizes, next: sizes },
  }
  const together = overlay({ ...automatic, boxes: Object.fromEntries(pins) }, automatic)
  let best: Attempt | null = null
  for (const geometry of [together, automatic]) {
    const pushed = placeChange({ diagram, geometry }, diagram, options)
    if (pushed?.defects === 0) return pushed.geometry
    if (pushed && (!best || pushed.defects < best.defects)) best = pushed
  }
  const beside = placePins(diagram, automatic, tokens)
  const isBetter = !best || checkLayout(diagram, beside).defects.length < best.defects
  return best && !isBetter ? best.geometry : beside
}

/**
 * ELK gives one direction to a whole graph. So a group with another direction than what is around it is a part of its
 * own: it is placed alone, and is one node of the part around it.
 */
type Parts = {
  /** The parts that hold an item, the closest first. The last one is `root`. */
  holding: (id: ItemId) => ItemId[]
  /** The groups that are the next parts in this one. */
  inside: (part: ItemId) => ItemId[]
}

function partsOf(diagram: Diagram): Parts {
  const parents = parentsOf(diagram)
  const turned = (diagram.groups ?? [])
    .filter(({ id, group }) => directionIn(diagram, id) !== directionIn(diagram, group ?? ROOT))
    .map(({ id }) => id)
    .sort()
  const holding = (id: ItemId) => [
    ...(parents.get(id) ?? []).filter((group) => turned.includes(group)),
    ROOT,
  ]
  return { holding, inside: (part) => turned.filter((id) => holding(id)[0] === part) }
}

/** What a part holds, from its own corner. An arrow that goes into another part has no points yet. */
type Part = { size: Size; rects: Map<ItemId, Rect>; routes: Map<ItemId, Route> }

type Work = {
  diagram: Diagram
  sizes: Sizes
  tokens: Tokens
  elk: Elk
  besideTitle: Set<ItemId>
}

async function placePart(id: ItemId, parts: Parts, work: Work): Promise<Part> {
  const { sizes, elk } = work
  const inner = new Map<ItemId, Part>()
  for (const group of parts.inside(id)) inner.set(group, await placePart(group, parts, work))
  const { graph, blocks, crossing } = graphOf(id, { parts, inner, work })
  const placed = graph.children?.length ? await elk.layout(graph) : graph

  const rects = new Map<ItemId, Rect>()
  const collect = (node: ElkNode) => {
    for (const child of node.children ?? []) {
      rects.set(child.id, wholePixels(child))
      collect(child)
    }
  }
  collect(placed)
  const routes = new Map<ItemId, Route>()
  for (const edge of placed.edges ?? []) {
    const label = sizes.labels.get(edge.id)
    const later = {
      points: [],
      ...(label && { label: { ...label, rect: { x: 0, y: 0, ...label } } }),
    }
    routes.set(edge.id, crossing.has(edge.id) ? later : routeOf(edge, sizes))
  }
  const put = (held: Map<ItemId, Rect>, { x, y }: Point) => {
    for (const [item, rect] of held) rects.set(item, { ...rect, x: rect.x + x, y: rect.y + y })
  }
  for (const [holder, block] of blocks) {
    const corner = rects.get(`${holder}:rows`)
    if (!corner) throw new Error(`no place for the items of ${holder}`)
    put(block.rects, corner)
  }
  for (const [group, part] of inner) {
    const corner = rects.get(group)
    // nothing is connected in it: it is in the rows, with all it holds
    const isInRows = [...blocks.values()].some(({ rects }) => rects.has(group))
    if (!corner || isInRows) continue
    put(part.rects, corner)
    for (const [edge, route] of part.routes) routes.set(edge, shiftedRoute(route, corner))
  }
  return {
    size: { w: Math.ceil(placed.width ?? 0), h: Math.ceil(placed.height ?? 0) },
    rects,
    routes,
  }
}

/** Items without a connection, placed in rows. ELK sees them as one node. */
type Block = { size: Size; rects: Map<ItemId, Rect> }

type PartOptions = { parts: Parts; inner: Map<ItemId, Part>; work: Work }

function graphOf(part: ItemId, { parts, inner, work }: PartOptions) {
  const { diagram, sizes, tokens, besideTitle } = work
  const { group: frame, spacing } = tokens
  const members = membersOf(diagram)
  const connections = [...(diagram.connections ?? [])].sort(byId)
  const connected = new Set(connections.flatMap(({ from, to }) => [from, to]))
  const blocks = new Map<ItemId, Block>()

  const isConnected = (id: ItemId): boolean =>
    connected.has(id) || (members.get(id) ?? []).some(isConnected)
  const smallest = (id: ItemId): Size => ({
    w: (sizes.titles.get(id)?.w ?? 0) + 2 * frame.labelX,
    h: frame.header + frame.padding,
  })
  /** The place of a group and everything in it, from its own corner. */
  const packGroup = (id: ItemId): Block => {
    const { size, rects } = pack(members.get(id) ?? [])
    const least = smallest(id)
    const inner = new Map(
      [...rects].map(([item, rect]) => [
        item,
        { ...rect, x: rect.x + frame.padding, y: rect.y + frame.header },
      ]),
    )
    return {
      size: {
        w: Math.max(least.w, size.w + 2 * frame.padding),
        h: size.h ? size.h + least.h : least.h,
      },
      rects: inner,
    }
  }
  const pack = (ids: ItemId[]): Block => {
    const items = ids.map((id) => {
      const box = sizes.boxes.get(id)
      return { id, ...(box ? { size: box, rects: new Map() } : packGroup(id)) }
    })
    const { size, corners } = packInRows(
      items.map((item) => item.size),
      spacing.groupsDown,
    )
    const rects = new Map<ItemId, Rect>()
    items.forEach((item, index) => {
      const { x, y } = corners[index] ?? { x: 0, y: 0 }
      rects.set(item.id, { x, y, ...item.size })
      for (const [id, rect] of item.rects) rects.set(id, { ...rect, x: rect.x + x, y: rect.y + y })
    })
    return { size, rects }
  }

  const paddingOf = (id: ItemId) => {
    const left = besideTitle.has(id) ? smallest(id).w : frame.padding
    return `[top=${frame.header},left=${left},bottom=${frame.padding},right=${frame.padding}]`
  }

  const childrenOf = (holder: ItemId): ElkNode[] => {
    const ids = members.get(holder) ?? []
    const nodes = ids.filter(isConnected).map((id): ElkNode => {
      const box = sizes.boxes.get(id)
      if (box) return { id, width: box.w, height: box.h, layoutOptions: atLeast(box) }
      const { w, h } = smallest(id)
      const own = inner.get(id)?.size
      if (own) {
        const size = { w: Math.max(w, own.w), h: Math.max(h, own.h) }
        return { id, width: size.w, height: size.h, layoutOptions: atLeast(size) }
      }
      return {
        id,
        width: w,
        height: h,
        children: childrenOf(id),
        layoutOptions: { 'elk.padding': paddingOf(id), ...atLeast({ w, h }) },
      }
    })
    const alone = ids.filter((id) => !isConnected(id))
    if (alone.length === 0) return nodes
    const block = pack(alone)
    blocks.set(holder, block)
    const isAlone = nodes.length === 0
    return [
      ...nodes,
      {
        id: `${holder}:rows`,
        width: block.size.w,
        height: block.size.h,
        // LAST_SEPARATE would put them strictly after, but it makes ELK fail on many nested diagrams
        layoutOptions: isAlone ? {} : { 'elk.layered.layering.layerConstraint': 'LAST' },
      },
    ]
  }

  // each arrow is in the smallest part that holds its two ends. A part inside it stands for what it holds
  const crossing = new Set<ItemId>()
  const edges = connections.flatMap((connection) => {
    const [from, to] = [parts.holding(connection.from), parts.holding(connection.to)]
    if (from.find((it) => to.includes(it)) !== part) return []
    const [start, end] = [from[from.indexOf(part) - 1], to[to.indexOf(part) - 1]]
    if (start || end) crossing.add(connection.id)
    const ends = { from: start ?? connection.from, to: end ?? connection.to }
    return [edgeOf({ ...connection, ...ends }, sizes)]
  })

  const graph: ElkNode = {
    id: part,
    children: childrenOf(part),
    edges,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': directionIn(diagram, part) === 'TB' ? 'DOWN' : 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.randomSeed': '1',
      'elk.json.shapeCoords': 'ROOT',
      'elk.json.edgeCoords': 'ROOT',
      'elk.padding': part === ROOT ? '[top=0,left=0,bottom=0,right=0]' : paddingOf(part),
      'elk.spacing.nodeNode': `${spacing.groupsDown}`,
      // the space is there twice when a label sits between two components
      'elk.layered.spacing.nodeNodeBetweenLayers': `${spacing.cardsInGroup / 2}`,
      'elk.spacing.edgeNode': `${ARROW_CLEARANCE}`,
      'elk.layered.spacing.edgeNodeBetweenLayers': `${ARROW_CLEARANCE}`,
      'elk.spacing.edgeEdge': `${ARROW_GAP}`,
      'elk.layered.spacing.edgeEdgeBetweenLayers': `${ARROW_GAP}`,
      'elk.spacing.edgeLabel': `${LABEL_GAP}`,
      'elk.spacing.portPort': `${END_GAP}`,
    },
  }
  return { graph, blocks, crossing }
}

/** The size, and more when the arrows of one side need it. */
function atLeast({ w, h }: Size) {
  return {
    'elk.nodeSize.constraints': '[PORTS, MINIMUM_SIZE]',
    'elk.nodeSize.minimum': `(${w},${h})`,
  }
}

/** What each group holds, and `root` for the top level, sorted by id. */
function membersOf(diagram: Diagram): Map<ItemId, ItemId[]> {
  const members = new Map<ItemId, ItemId[]>()
  for (const item of [...(diagram.groups ?? []), ...(diagram.components ?? [])].sort(byId)) {
    const holder = item.group ?? ROOT
    members.set(holder, [...(members.get(holder) ?? []), item.id])
  }
  return members
}

function byId(a: { id: string }, b: { id: string }): number {
  return a.id < b.id ? -1 : 1
}

function edgeOf({ id, from, to }: Connection, { labels }: Sizes): ElkExtendedEdge {
  const label = labels.get(id)
  return {
    id,
    sources: [from],
    targets: [to],
    labels: label
      ? [
          {
            text: label.lines.join('\n'),
            width: label.w,
            height: label.h,
            layoutOptions: {
              'elk.edgeLabels.inline': 'true',
              'elk.edgeLabels.placement': 'CENTER',
            },
          },
        ]
      : [],
  }
}

function geometryOf(
  diagram: Diagram,
  { rects, routes }: Part,
  { sizes, tokens, revision }: { sizes: Sizes; tokens: Tokens; revision: number },
): Geometry {
  const rectOf = (id: ItemId): Rect => {
    const rect = rects.get(id)
    if (!rect) throw new Error(`no place for ${id}`)
    return rect
  }
  const boxes = Object.fromEntries((diagram.components ?? []).map(({ id }) => [id, rectOf(id)]))
  const groups = Object.fromEntries(
    (diagram.groups ?? []).map(({ id }) => {
      const frame = rectOf(id)
      const { labelX, labelY } = tokens.group
      const title = {
        w: 0,
        h: 0,
        ...sizes.titles.get(id),
        x: frame.x + labelX,
        y: frame.y + labelY,
      }
      return [id, { frame, title }]
    }),
  )
  const bounds = union([
    ...Object.values(boxes),
    ...Object.values(groups).map(({ frame }) => frame),
    ...[...routes.values()].flatMap(({ points, label }) => [
      ...points.map((point) => ({ ...point, w: 0, h: 0 })),
      ...(label ? [label.rect] : []),
    ]),
  ])
  const geometry = {
    revision,
    bounds,
    boxes,
    groups,
    routes: Object.fromEntries(routes),
    text: sizes.text,
  }
  const isWhole = [...routes.values()].every(({ points }) => points.length > 0)
  return isWhole ? geometry : reroute(diagram, geometry, new Set())
}

function routeOf(edge: ElkExtendedEdge, { labels }: Sizes): Route {
  const section = edge.sections?.[0]
  if (!section) throw new Error(`no path for the connection ${edge.id}`)
  const points = straighten([section.startPoint, ...(section.bendPoints ?? []), section.endPoint])
  const label = labels.get(edge.id)
  const place = edge.labels?.[0]
  if (!label || !place) return { points }
  return { points, label: { rect: wholePixels(place), lines: label.lines } }
}

/** Both edges are rounded, so that an arrow that touches one still does. */
function wholePixels(shape: { x?: number; y?: number; width?: number; height?: number }): Rect {
  const { x = 0, y = 0, width = 0, height = 0 } = shape
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.round(x + width) - Math.round(x),
    h: Math.round(y + height) - Math.round(y),
  }
}

/** Whole pixels, and no segment that leans: ELK can be up to half a pixel off. */
function straighten(points: Point[]): Point[] {
  const result: Point[] = []
  points.forEach((point, index) => {
    const before = points[index - 1]
    const last = result[index - 1]
    const isSame = (a: number, b: number) => Math.abs(a - b) < 1
    result.push({
      x: before && last && isSame(before.x, point.x) ? last.x : Math.round(point.x),
      y: before && last && isSame(before.y, point.y) ? last.y : Math.round(point.y),
    })
  })
  return result
}

function titlesCrossed({ groups, routes }: Geometry): ItemId[] {
  const segments = Object.values(routes).flatMap(({ points }) => segmentsOf(points))
  return Object.entries(groups)
    .filter(([, { title }]) => segments.some((segment) => enters(segment, title)))
    .map(([id]) => id)
}
