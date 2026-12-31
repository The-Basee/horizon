import type { Diagram, Mark } from '@/ipc'
import type { Geometry } from '@/layout'
import { MarkShape } from './mark-shape.tsx'
import type { Assets } from './picture.tsx'
import { Scene } from './scene.tsx'
import { type ThemeName, themes } from './theme.ts'
import { titleHeight } from './title.tsx'

const MARGIN = 32

interface SceneFileProps {
  diagram: Diagram
  geometry: Geometry
  theme: ThemeName
  assets: Assets
  /** What the person drew. The bounds of the geometry must hold it: see `drawnPicture`. */
  marks?: Mark[]
  /** Without it, what is behind the picture is seen. */
  hasBackground?: boolean
}

/** A diagram as a whole SVG, with its title and a margin: what the exported files are made from. */
export function SceneFile({
  diagram,
  geometry,
  theme,
  assets,
  marks = [],
  hasBackground = true,
}: SceneFileProps) {
  const { x, y, w, h } = geometry.bounds
  const left = x - MARGIN
  const top = y - titleHeight(diagram) - MARGIN
  const width = w + 2 * MARGIN
  const height = y + h + MARGIN - top
  const names = (diagram.components ?? []).map(({ name }) => name)
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`${left} ${top} ${width} ${height}`}
      width={width}
      height={height}
    >
      <title>{diagram.title}</title>
      <desc>{names.join(', ')}</desc>
      {hasBackground ? (
        <rect
          x={left}
          y={top}
          width={width}
          height={height}
          fill={themes[theme].background.color}
        />
      ) : null}
      <Scene {...{ diagram, geometry, theme, assets }} idPrefix="p" hasTitle />
      {marks.map((mark) => (
        <MarkShape key={mark.id} mark={mark} theme={themes[theme]} />
      ))}
    </svg>
  )
}
