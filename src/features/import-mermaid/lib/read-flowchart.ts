// The only file that knows the parser of Mermaid. Its version is fixed: `read-flowchart.test.ts` fails when it changes.
import { detectFlowchart, parseFlowchart } from '@mermaid-js/diagram-flowchart/language'
import type { Connection, Direction } from '@/ipc'
import type { Source } from './find-flowcharts'
import { labelLines } from './label-lines'

export type Flowchart = {
  title: string | null
  direction: Direction
  /** A group is after the one that holds it. */
  groups: { id: string; name: string; group: string | null; direction: Direction | null }[]
  components: { id: string; lines: string[]; isDatabase: boolean; group: string | null }[]
  connections: Required<Pick<Connection, 'from' | 'to' | 'kind' | 'label'>>[]
  ignored: { styles: number; links: number; connections: number }
}

export type Reading = { flowchart: Flowchart } | { problem: string }

/** The limit of a diagram, in the core. */
const MOST_COMPONENTS = 500
/** Far more than a person can read. The parser takes minutes for 100,000. */
const MOST_CONNECTIONS = 10_000

export function readFlowchart({ text, linesBefore }: Source): Reading {
  if (!text.trim()) return { problem: 'There is no diagram in this text.' }
  if (!detectFlowchart(text)) return { problem: 'Horizon imports Mermaid flowcharts only.' }

  const { model, diagnostics } = parseFlowchart(text, { maxNodes: 1e5, maxEdges: MOST_CONNECTIONS })
  const error = diagnostics.find(({ severity }) => severity === 'error')
  if (error) {
    const line = linesBefore + text.slice(0, error.range.start).split('\n').length
    return { problem: `Line ${line}: ${error.message}` }
  }

  const { subgraphs, edges } = model
  const holders = new Map(subgraphs.flatMap(({ id, nodes }) => nodes.map((node) => [node, id])))
  const above = (id: string): string[] => {
    const holder = holders.get(id)
    return holder === undefined ? [] : [...above(holder), holder]
  }
  const groupIds = new Set(subgraphs.map(({ id }) => id))
  // an edge to a subgraph also makes a vertex of it
  const vertices = model.vertices.filter(({ id }) => !groupIds.has(id))
  if (vertices.length === 0) return { problem: 'This flowchart is empty.' }
  if (vertices.length > MOST_COMPONENTS) {
    return {
      problem: `This flowchart has ${vertices.length} components. A diagram has at most ${MOST_COMPONENTS}.`,
    }
  }

  // Horizon does not join a group and what it holds, and has no invisible line
  const kept = edges.filter(
    ({ start, end, stroke }) =>
      stroke !== 'invisible' &&
      !(start === end && groupIds.has(start)) &&
      !above(start).includes(end) &&
      !above(end).includes(start),
  )
  return {
    flowchart: {
      title: model.title ? labelLines(model.title).join(' ') : null,
      direction: directionOf(model.direction) ?? 'TB',
      groups: subgraphs
        .toSorted((a, b) => above(a.id).length - above(b.id).length)
        .map(({ id, title, labelType, dir }) => ({
          id,
          name: labelLines(title, labelType === 'markdown').join(' ') || id,
          group: holders.get(id) ?? null,
          direction: directionOf(dir),
        })),
      components: vertices.map(({ id, text: label, labelType, type }) => {
        const lines = labelLines(label, labelType === 'markdown')
        return {
          id,
          lines: lines.length > 0 ? lines : [id],
          isDatabase: type === 'cylinder',
          group: holders.get(id) ?? null,
        }
      }),
      connections: kept.map(({ start, end, type, stroke, text: label, labelType }) => ({
        from: start,
        to: end,
        kind: type.startsWith('double_')
          ? 'two_way'
          : type === 'arrow_open'
            ? 'relation'
            : stroke === 'dotted'
              ? 'async'
              : 'request',
        label: labelLines(label, labelType === 'markdown').join(' ') || null,
      })),
      ignored: {
        styles:
          model.classes.length +
          model.vertices.filter(({ styles }) => styles.length > 0).length +
          edges.filter(({ style }) => style && style.length > 0).length,
        links: model.links.length + model.callbacks.length,
        connections: edges.length - kept.length,
      },
    },
  }
}

/** Horizon has no diagram from right to left or from bottom to top: it takes the same axis. */
function directionOf(direction: string | undefined): Direction | null {
  if (!direction) return null
  return direction === 'LR' || direction === 'RL' ? 'LR' : 'TB'
}
