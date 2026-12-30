import { EdgeLabelRenderer, type EdgeProps } from '@xyflow/react'
import { memo } from 'react'
import { Connection } from '@/scene/connection'
import { Label } from '@/scene/label'
import { themes } from '@/scene/theme'
import { type ConnectionEdge as ConnectionEdgeType, LAYERS } from './to-flow'

/** An arrow and its label. When its path changes, the old one leaves while the new one arrives. */
export const ConnectionEdge = memo(
  function ConnectionEdge({ data }: EdgeProps<ConnectionEdgeType>) {
    if (!data) return null
    return data.arrows.map(({ route: { points, label }, opacity }) => (
      <g key={JSON.stringify([points, label])} opacity={opacity}>
        <Connection connection={data.connection} route={{ points }} theme={themes.dark} />
        {label ? (
          // over every arrow, not only its own
          <EdgeLabelRenderer>
            <svg
              aria-hidden
              className="absolute top-0 left-0 size-px overflow-visible"
              style={{ zIndex: LAYERS.label, opacity }}
            >
              <Label label={label} theme={themes.dark} />
            </svg>
          </EdgeLabelRenderer>
        ) : null}
      </g>
    ))
  },
  (before, after) => before.data === after.data,
)
