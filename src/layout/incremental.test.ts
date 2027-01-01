import { expect, it } from 'vitest'
import { check, layoutInNode, readBenchmark } from '../../benchmarks/layout.ts'
import type { Component, Diagram, Point } from '../ipc/index.ts'
import { movedItems } from './changes.ts'
import type { Geometry } from './types.ts'

const store = readBenchmark('m2-online-store')
const DIAGRAM: Diagram = {
  groups: [{ id: 'server', name: 'Server' }],
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', group: 'server' },
    { id: 'db', name: 'Database', group: 'server' },
  ],
  connections: [
    { id: 'https', from: 'web', to: 'api', label: 'HTTPS' },
    { id: 'sql', from: 'api', to: 'db', label: 'SQL' },
  ],
}

async function change(diagram: Diagram, next: Diagram) {
  const before = await layoutInNode(diagram)
  const after = await layoutInNode(next, 2, { diagram, geometry: before })
  expect(check(next, after).defects).toEqual([])
  expect(after.revision).toBe(2)
  return { before, after }
}

function edit(diagram: Diagram, id: string, patch: Partial<Component>): Diagram {
  const components = diagram.components?.map((component) =>
    component.id === id ? { ...component, ...patch } : component,
  )
  return { ...diagram, components }
}

const cornerOf = ({ boxes }: Geometry, id: string): Point => {
  const { x = Number.NaN, y = Number.NaN } = boxes[id] ?? {}
  return { x, y }
}

it('rename_only_updates_label: a name of the same size changes nothing else', async () => {
  const { before, after } = await change(DIAGRAM, edit(DIAGRAM, 'api', { name: 'HTTP API' }))

  expect(after.text.api?.name).toEqual(['HTTP API'])
  expect({ ...after, text: null }).toEqual({ ...before, revision: 2, text: null })
})

it('add_edge_moves_nothing: only the new arrow is drawn', async () => {
  const connections = [...(DIAGRAM.connections ?? []), { id: 'new', from: 'web', to: 'db' }]
  const { before, after } = await change(DIAGRAM, { ...DIAGRAM, connections })

  expect([after.boxes, after.groups]).toEqual([before.boxes, before.groups])
  expect(after.routes).toMatchObject(before.routes)
})

it('puts something new after what it is connected to, in the direction of the diagram', async () => {
  for (const direction of ['LR', 'TB'] as const) {
    const diagram = { ...DIAGRAM, direction }
    const { before, after } = await change(diagram, {
      ...diagram,
      components: [...(diagram.components ?? []), { id: 'cache', name: 'Cache' }],
      connections: [...(diagram.connections ?? []), { id: 'new', from: 'db', to: 'cache' }],
    })

    expect(movedItems(before, after)).toEqual([])
    const [db, cache] = [cornerOf(after, 'db'), cornerOf(after, 'cache')]
    const { w = 0, h = 0 } = after.boxes.db ?? {}
    if (direction === 'LR') expect(cache.x).toBeGreaterThan(db.x + w)
    else expect(cache.y).toBeGreaterThan(db.y + h)
  }
})

it('puts something new without a connection beside its group', async () => {
  const lone = { id: 'cache', name: 'Cache', group: 'server' }
  const { before, after } = await change(DIAGRAM, {
    ...DIAGRAM,
    components: [...(DIAGRAM.components ?? []), lone],
  })

  expect(movedItems(before, after)).toEqual([])
})

it('starts an empty diagram, and a group with nothing in it', async () => {
  await change({}, { components: [{ id: 'a', name: 'A' }] })
  await change(DIAGRAM, { ...DIAGRAM, groups: [...(DIAGRAM.groups ?? []), { id: 'g', name: 'G' }] })
})

it('makes the frame smaller when a member leaves', async () => {
  const { before, after } = await change(DIAGRAM, edit(DIAGRAM, 'db', { group: null }))

  expect(after.groups.server?.frame.w).toBeLessThan(before.groups.server?.frame.w ?? 0)
})

it('big_change_goes_full: another direction gives the places of a whole layout', async () => {
  const next: Diagram = { ...store, direction: 'TB' }
  const whole = await layoutInNode(next)
  const { after } = await change(store, next)

  const [first = ''] = Object.keys(whole.boxes)
  const by = {
    x: cornerOf(after, first).x - cornerOf(whole, first).x,
    y: cornerOf(after, first).y - cornerOf(whole, first).y,
  }
  for (const id of Object.keys(whole.boxes)) {
    const { x, y } = cornerOf(whole, id)
    expect(cornerOf(after, id)).toEqual({ x: x + by.x, y: y + by.y })
  }
})

it('leaves a component where it is when its pin is taken away, and moves it away from one that is dropped on it', async () => {
  const placed = edit(DIAGRAM, 'web', { pin: { x: -600, y: 200 } })
  const { after } = await change(placed, edit(placed, 'web', { pin: null }))
  expect(cornerOf(after, 'web')).toEqual({ x: -600, y: 200 })

  const free: Diagram = {
    components: [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
      { id: 'c', name: 'C' },
    ],
  }
  const target = cornerOf(await layoutInNode(free), 'b')
  const dropped = await change(free, edit(free, 'a', { pin: target }))
  expect(cornerOf(dropped.after, 'a')).toEqual(target)
  expect(cornerOf(dropped.after, 'b')).not.toEqual(target)
})

it('gives the same places whatever the order of the items', async () => {
  const next: Diagram = {
    ...store,
    components: [
      ...(store.components ?? []),
      { id: 'one', name: 'One' },
      { id: 'two', name: 'Two' },
    ],
    connections: [...(store.connections ?? []), { id: 'new', from: 'one', to: 'two' }],
  }
  const reversed: Diagram = {
    ...next,
    groups: next.groups?.toReversed(),
    components: next.components?.toReversed(),
    connections: next.connections?.toReversed(),
  }
  const { after } = await change(store, next)

  expect((await change(store, reversed)).after).toEqual(after)
})
