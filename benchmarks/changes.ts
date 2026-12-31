// The changes of `changes/`: an operation names an item by its name, or by its `ref`, so that a file can be read.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Diagram, Direction, Operation } from '../src/ipc/index.ts'
import { movedItems } from '../src/layout/changes.ts'
import type { Geometry } from '../src/layout/types.ts'
import { layoutInNode, readBenchmark } from './layout.ts'

type Change = { benchmark: string; direction?: Direction; operations: Operation[] }

const folder = join(process.cwd(), 'benchmarks/changes')

export const changeNames = readdirSync(folder)
  .map((name) => name.replace('.json', ''))
  .sort()

export function readChange(name: string): { before: Diagram; after: Diagram } {
  const { benchmark, direction, operations }: Change = JSON.parse(readFileSync(join(folder, `${name}.json`), 'utf8'))
  const before = { ...readBenchmark(benchmark), ...(direction && { direction }) }
  return { before, after: operations.reduce(apply, before) }
}

/** What Rust does with these operations. Only what the files need. */
function apply(diagram: Diagram, operation: Operation): Diagram {
  const { components = [], groups = [], connections = [] } = diagram
  const idOf = (name: string) => {
    const item = [...components, ...groups].find((item) => item.id === name || item.name === name)
    if (!item) throw new Error(`nothing is called ${name}`)
    return item.id
  }
  switch (operation.op) {
    case 'add_component':
    case 'add_group': {
      const { ref, name, group } = operation
      const item = { id: ref ?? name, name, group: group ? idOf(group) : null }
      return operation.op === 'add_group'
        ? { ...diagram, groups: [...groups, item] }
        : { ...diagram, components: [...components, item] }
    }
    case 'remove_component': {
      const id = idOf(operation.target)
      return {
        ...diagram,
        components: components.filter((component) => component.id !== id),
        connections: connections.filter(({ from, to }) => from !== id && to !== id),
      }
    }
    case 'update_component':
    case 'move_to_group': {
      const id = idOf(operation.target)
      const patch =
        operation.op === 'move_to_group'
          ? { group: operation.group ? idOf(operation.group) : null }
          : { name: operation.patch.name ?? '' }
      return {
        ...diagram,
        components: components.map((component) => (component.id === id ? { ...component, ...patch } : component)),
      }
    }
    case 'connect': {
      const { from, to, label } = operation
      const connection = { id: 'new-connection', from: idOf(from), to: idOf(to), label }
      return { ...diagram, connections: [...connections, connection] }
    }
    default:
      throw new Error(`${operation.op} is not in these files`)
  }
}

/** Lays out both diagrams, the second one from the first. */
export async function layOutChange(name: string) {
  const { before, after } = readChange(name)
  const geometry = await layoutInNode(before)
  const start = performance.now()
  const next = await layoutInNode(after, 2, { diagram: before, geometry })
  const ms = performance.now() - start
  return { before, after, geometry, next, ms, ...movementOf(before, geometry, next) }
}

/** How many of the components that were there moved, and which part of them. */
function movementOf(before: Diagram, geometry: Geometry, next: Geometry) {
  const moved = movedItems(geometry, next).length
  return { moved, part: moved / (before.components?.length ?? 1) }
}
