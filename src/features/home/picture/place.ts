import type { Component, Connection, Diagram, Group } from '@/ipc'

export type Cell = { column: number; row: number }
export type PlacedGroup = Cell & { group: Group; rows: number }
export type Places = {
  columns: number
  rows: number
  cells: Map<string, Cell>
  groups: PlacedGroup[]
}

/**
 * Puts each component in a cell of a grid: what calls is before what is called, and a group is a piece of a column.
 *
 * shortcut: only for the pictures of Home, use the geometry of the layout engine (L1.1) when it exists.
 */
export function place(diagram: Diagram): Places {
  const groups = new Map((diagram.groups ?? []).map((group) => [group.id, group]))
  // a picture shows the outer groups only
  const outer = (id: string): string => {
    const holder = groups.get(id)?.group
    return holder ? outer(holder) : id
  }
  const blockOf = new Map<string, string>()
  const blocks = new Map<string, Component[]>()
  for (const component of diagram.components ?? []) {
    const block = component.group ? outer(component.group) : component.id
    blockOf.set(component.id, block)
    blocks.set(block, [...(blocks.get(block) ?? []), component])
  }

  const columnOf = columns([...blocks.keys()], diagram.connections ?? [], blockOf)
  const cells = new Map<string, Cell>()
  const placed: PlacedGroup[] = []
  const filled: number[] = []
  for (const [block, components] of blocks) {
    const column = columnOf.get(block) ?? 0
    const row = filled[column] ?? 0
    components.forEach(({ id }, index) => {
      cells.set(id, { column, row: row + index })
    })
    const group = groups.get(block)
    if (group) placed.push({ group, column, row, rows: components.length })
    filled[column] = row + components.length
  }
  return { columns: filled.length, rows: Math.max(0, ...filled), cells, groups: placed }
}

/** One column after the furthest block that leads to it. A connection that closes a loop is not counted. */
function columns(blocks: string[], connections: Connection[], blockOf: Map<string, string>) {
  const from = new Map<string, Set<string>>()
  for (const connection of connections) {
    const source = blockOf.get(connection.from) ?? connection.from
    const target = blockOf.get(connection.to) ?? connection.to
    if (source !== target) from.set(target, (from.get(target) ?? new Set()).add(source))
  }
  const found = new Map<string, number>()
  const open = new Set<string>()
  const columnOf = (block: string): number => {
    const known = found.get(block)
    if (known !== undefined) return known
    open.add(block)
    const before = [...(from.get(block) ?? [])].filter((id) => blocks.includes(id) && !open.has(id))
    const column = Math.max(-1, ...before.map(columnOf)) + 1
    open.delete(block)
    found.set(block, column)
    return column
  }
  // the columns without a hole: a loop can leave one empty
  const all = blocks.map((block) => [block, columnOf(block)] as const)
  const used = [...new Set(all.map(([, column]) => column))].sort((a, b) => a - b)
  return new Map(all.map(([block, column]) => [block, used.indexOf(column)]))
}
