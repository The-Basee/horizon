import { expect, it } from 'vitest'
import type { Diagram } from '@/ipc'
import { layoutInNode, readBenchmark } from '../../../../benchmarks/layout'
import { type Arrow, LAYERS, toFlow } from './to-flow'

const copy = <T>(value: T): T => structuredClone(value)

async function pictureOf(diagram: Diagram, revision = 1) {
  return { diagram, geometry: await layoutInNode(diagram, revision) }
}

it('puts each item at the place of the geometry', async () => {
  const picture = await pictureOf(readBenchmark('m4-payments'))
  const { nodes, edges } = toFlow(picture)
  const { boxes, groups, routes } = picture.geometry

  const places = Object.fromEntries(
    nodes.map(({ id, position, width, height }) => [id, { ...position, w: width, h: height }]),
  )
  const frames = Object.entries(groups).map(([id, { frame }]) => [id, frame])
  expect(places).toEqual({ ...boxes, ...Object.fromEntries(frames) })
  expect(Object.fromEntries(edges.map(({ id, data }) => [id, data?.arrows[0]?.route]))).toEqual(
    routes,
  )
})

it('keeps the same objects for what did not change', async () => {
  const picture = await pictureOf(readBenchmark('s1-web-api-db'))
  const before = toFlow(picture)
  // Rust sends the whole diagram again, so every object is new
  const next = copy(picture)
  const [first] = next.diagram.components ?? []
  if (!first) throw new Error('the benchmark has no component')
  first.name = 'Renamed'

  const after = toFlow(next, undefined, before)

  const changed = after.nodes.filter((node) => !before.nodes.includes(node))
  expect(changed.map(({ id }) => id)).toEqual([first.id])
  // the names of its two ends are what a screen reader says about an arrow
  for (const edge of after.edges) {
    const isBeside = edge.source === first.id || edge.target === first.id
    expect(before.edges.includes(edge)).toBe(!isBeside)
  }
})

it('keeps the drawing of an item that only moves', async () => {
  const picture = await pictureOf(readBenchmark('s1-web-api-db'))
  const before = toFlow(picture)
  const next = copy(picture)
  for (const box of Object.values(next.geometry.boxes)) box.x += 10

  const { nodes } = toFlow(next, undefined, before)

  expect(nodes.map(({ position }) => position.x)).toEqual(
    before.nodes.map(({ position }) => position.x + 10),
  )
  for (const [n, { data }] of nodes.entries()) expect(data).toBe(before.nodes[n]?.data)
})

it('puts an inner group over its outer group, and under the arrows and the components', async () => {
  const diagram: Diagram = {
    groups: [
      { id: 'inner', name: 'Inner', group: 'outer' },
      { id: 'outer', name: 'Outer' },
    ],
    components: [{ id: 'a', name: 'A', group: 'inner' }],
  }

  const { nodes } = toFlow(await pictureOf(diagram))

  const layer = Object.fromEntries(nodes.map(({ id, zIndex }) => [id, zIndex ?? 0]))
  expect(layer).toEqual({ outer: 0, inner: 1, a: LAYERS.component })
  expect(LAYERS.arrow).toBeGreaterThan(1)
})

it('leaves out what has no place yet, and its arrows', async () => {
  const { diagram, geometry } = await pictureOf(readBenchmark('s1-web-api-db'))
  const [first] = diagram.components ?? []
  if (!first) throw new Error('the benchmark has no component')
  delete geometry.boxes[first.id]

  const { nodes, edges } = toFlow({ diagram, geometry })

  expect(nodes.map(({ id }) => id)).not.toContain(first.id)
  expect(edges.filter(({ source, target }) => [source, target].includes(first.id))).toEqual([])
})

it('fades only the arrows whose path changed', async () => {
  const picture = await pictureOf(readBenchmark('s1-web-api-db'))
  const { routes } = picture.geometry
  const [moved, created, ...others] = Object.keys(routes)
  if (!moved || !created) throw new Error('the benchmark has too few connections')
  const old = { points: [{ x: 0, y: 0 }] }
  const arrows = Object.fromEntries(
    Object.entries(routes).map(([id, route]) => [id, [{ route, opacity: 1 }]]),
  )
  arrows[moved] = [{ route: old, opacity: 1 }]
  delete arrows[created]

  const { edges } = toFlow(picture, { arrows, progress: 0.25 })

  const shown = Object.fromEntries(edges.map(({ id, data }) => [id, data?.arrows]))
  expect(shown).toEqual({
    [moved]: [
      { route: routes[moved], opacity: 0.25 },
      { route: old, opacity: 0.75 },
    ],
    [created]: [{ route: routes[created], opacity: 0.25 }],
    ...Object.fromEntries(others.map((id) => [id, [{ route: routes[id], opacity: 1 }]])),
  })
})

it('goes on from the arrows on the screen when a movement is interrupted', async () => {
  const picture = await pictureOf(readBenchmark('s1-web-api-db'))
  const [id] = Object.keys(picture.geometry.routes)
  if (!id) throw new Error('the benchmark has no connection')
  const route = picture.geometry.routes[id]
  const [a, b] = [{ points: [{ x: 0, y: 0 }] }, { points: [{ x: 9, y: 9 }] }]
  const shown = (arrows: Arrow[], progress: number) =>
    toFlow(picture, { arrows: { [id]: arrows }, progress }).edges.find((edge) => edge.id === id)
      ?.data?.arrows

  const half = [
    { route: b, opacity: 0.25 },
    { route: a, opacity: 0.75 },
  ]
  expect(shown(half, 0)).toEqual([{ route, opacity: 0 }, ...half])
  expect(
    shown([{ route: a, opacity: 0.5 }, ...(route ? [{ route, opacity: 0.5 }] : [])], 0),
  ).toEqual([
    { route, opacity: 0.5 },
    { route: a, opacity: 0.5 },
  ])
})
