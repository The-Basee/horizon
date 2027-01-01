import { ViewportPortal } from '@xyflow/react'
import type { Diagram } from '@/ipc'
import type { Geometry } from '@/layout'
import { Legend, legendOf } from '@/scene/legend'
import { themes } from '@/scene/theme'

interface SurroundingsProps {
  diagram: Diagram
  geometry: Geometry
}

/** The legend under the diagram, at the same place as in an exported file. */
export function Surroundings({ diagram, geometry: { bounds } }: SurroundingsProps) {
  const kinds = legendOf(diagram)
  if (kinds.length === 0) return null
  return (
    <ViewportPortal>
      <svg
        role="img"
        aria-label="Legend"
        width={1}
        height={1}
        className="pointer-events-none absolute start-0 top-0 overflow-visible"
      >
        <Legend kinds={kinds} bounds={bounds} theme={themes.dark} />
      </svg>
    </ViewportPortal>
  )
}
