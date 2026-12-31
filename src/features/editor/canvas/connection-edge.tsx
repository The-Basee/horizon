import { EdgeLabelRenderer, type EdgeProps } from '@xyflow/react'
import { memo } from 'react'
import { Connection } from '@/scene/connection'
import { Label } from '@/scene/label'
import { type Theme, themes } from '@/scene/theme'
import tokens from '../../../../docs/design/tokens.json'
import { type ConnectionEdge as ConnectionEdgeType, LAYERS } from './to-flow'

/** What the person selected, brighter. An export never shows it. */
const bright = { color: tokens.colors.starlight, opacity: 1 }
const selectedTheme: Theme = { ...themes.dark, line: bright, arrow: bright }

/** An arrow and its label. When its path changes, the old one leaves while the new one arrives. */
export const ConnectionEdge = memo(
  function ConnectionEdge({ data, selected }: EdgeProps<ConnectionEdgeType>) {
    if (!data) return null
    return data.arrows.map(({ route: { points, label }, opacity }) => (
      <g key={JSON.stringify([points, label])} opacity={opacity}>
        <Connection
          connection={data.connection}
          route={{ points }}
          theme={selected ? selectedTheme : themes.dark}
        />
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
  (before, after) => before.data === after.data && before.selected === after.selected,
)
