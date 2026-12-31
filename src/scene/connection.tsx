import type { Connection as ConnectionData } from '@/ipc'
import type { Route } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { arrowPath } from './arrow-path.ts'
import type { Theme } from './theme.ts'

interface ConnectionProps {
  connection: ConnectionData
  route: Route
  theme: Theme
}

const { lineWidth, lineRadius } = tokens.spacing

/** Each kind has its own line and heads, so that a colour is never needed to tell them apart. */
const LOOKS = {
  request: { width: lineWidth, dash: undefined, atStart: false, atEnd: true },
  async: { width: lineWidth, dash: '6 4', atStart: true, atEnd: false },
  two_way: { width: lineWidth, dash: undefined, atStart: true, atEnd: true },
  relation: { width: 1, dash: undefined, atStart: false, atEnd: false },
}

/** The arrow without its label. The heads are paths: a `<marker>` is not the same in every reader. */
export function Connection({ connection, route, theme }: ConnectionProps) {
  const look = LOOKS[connection.kind ?? 'request']
  // drawn from the target, so that a dash always touches the head
  const points = look.dash ? route.points.toReversed() : route.points
  const { line, heads } = arrowPath(points, look, lineRadius)
  return (
    <g fill="none">
      <path
        d={line}
        stroke={theme.arrow.color}
        strokeWidth={look.width}
        strokeDasharray={look.dash}
      />
      {heads ? (
        <path
          d={heads}
          stroke={theme.arrow.color}
          strokeWidth={look.width}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </g>
  )
}
