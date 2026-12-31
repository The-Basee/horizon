// Five diagrams where some groups have another direction than what is around them, one of them inside another one.
import type { Diagram, Direction } from '../src/ipc/index.ts'
import { readBenchmark } from './layout.ts'

/** The groups that turn, by their name. */
export const TURNED: Record<string, string[]> = {
  'm2-online-store': ['Services'],
  'm7-clinic-arabic': [],
  'm9-kubernetes': ['Control plane', 'Shop'],
  'l2-multi-region': ['Private network'],
  'l5-dense': [],
}

export function readMixed(name: string, direction: Direction): Diagram {
  const diagram = readBenchmark(name)
  const other: Direction = direction === 'LR' ? 'TB' : 'LR'
  const names = TURNED[name] ?? []
  const groups = diagram.groups?.map((group) => {
    // no name: every group
    const isTurned = names.length === 0 || names.includes(group.name)
    return { ...group, direction: isTurned ? other : null }
  })
  return { ...diagram, direction, groups }
}
