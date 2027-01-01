import { ViewportPortal } from '@xyflow/react'
import type { Diagram } from '@/ipc'
import type { Geometry } from '@/layout'
import { Legend, legendOf } from '@/scene/legend'
import { themes } from '@/scene/theme'
import { type Heading, Title } from '@/scene/title'

interface SurroundingsProps {
  diagram: Diagram
  geometry: Geometry
  heading: Heading
}

/** The title over the diagram and the legend under it, at the same place as in an exported file. */
export function Surroundings({ diagram, geometry: { bounds }, heading }: SurroundingsProps) {
  const kinds = legendOf(diagram)
  const title = [diagram.title, diagram.subtitle].filter(Boolean).join(', ')
  if (!title && kinds.length === 0) return null
  return (
    <ViewportPortal>
      <svg
        role="img"
        aria-label={title || 'Legend'}
        width={1}
        height={1}
        className="pointer-events-none absolute start-0 top-0 overflow-visible"
      >
        <Title heading={heading} bounds={bounds} theme={themes.dark} />
        <Legend kinds={kinds} bounds={bounds} theme={themes.dark} />
      </svg>
    </ViewportPortal>
  )
}
