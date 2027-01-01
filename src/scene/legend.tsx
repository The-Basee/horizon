import type { Connection as ConnectionData, Diagram } from '@/ipc'
import type { Rect } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { Connection } from './connection.tsx'
import { SceneText } from './scene-text.tsx'
import type { Theme } from './theme.ts'

type Kind = NonNullable<ConnectionData['kind']>

interface LegendProps {
  kinds: Kind[]
  /** What the diagram and the drawing take. */
  bounds: Rect
  theme: Theme
}

const NAMES: Record<Kind, string> = {
  request: 'Request',
  async: 'Async / event',
  two_way: 'Two-way',
  relation: 'Relation',
}
const KINDS = Object.keys(NAMES) as Kind[]
/** The space between the diagram and the legend, the length of an example, and the space before its name. */
const GAP = 24
const EXAMPLE = 36
const NAME_GAP = 10
const ROW = 20

/** The kinds that a diagram uses, when the person asked for the legend. */
export function legendOf({ show_legend, connections = [] }: Diagram): Kind[] {
  if (!show_legend) return []
  const used = new Set(connections.map(({ kind }) => kind ?? 'request'))
  return KINDS.filter((kind) => used.has(kind))
}

/** What the legend adds under the bounds of the diagram. */
export function legendHeight(kinds: Kind[]): number {
  return kinds.length ? GAP + kinds.length * ROW : 0
}

/** Under the diagram, aligned with its left side: a short example of each line, and its name. */
export function Legend({ kinds, bounds, theme }: LegendProps) {
  const { x } = bounds
  return kinds.map((kind, index) => {
    const top = bounds.y + bounds.h + GAP + index * ROW
    const y = top + ROW / 2
    const points = [
      { x, y },
      { x: x + EXAMPLE, y },
    ]
    return (
      <g key={kind}>
        <Connection
          connection={{ id: kind, from: '', to: '', kind }}
          route={{ points }}
          theme={theme}
        />
        <SceneText
          lines={[NAMES[kind]]}
          x={x + EXAMPLE + NAME_GAP}
          top={top}
          style={{ ...tokens.text.caption, line: ROW }}
          paint={theme.caption}
        />
      </g>
    )
  })
}
