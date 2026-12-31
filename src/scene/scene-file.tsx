import type { Diagram, Mark } from '@/ipc'
import type { Geometry, Rect } from '@/layout'
import { Legend, legendHeight, legendOf } from './legend.tsx'
import { MarkShape } from './mark-shape.tsx'
import type { Assets } from './picture.tsx'
import { Scene } from './scene.tsx'
import { Sky } from './sky.tsx'
import { type ThemeName, themes } from './theme.ts'
import { type Heading, headingHeight } from './title.tsx'

const MARGIN = 32

interface SceneFileProps {
  diagram: Diagram
  geometry: Geometry
  theme: ThemeName
  assets: Assets
  /** What the person drew. The bounds of the geometry must hold it: see `drawnPicture`. */
  marks?: Mark[]
  /** With `none`, what is behind the picture is seen. */
  background?: 'plain' | 'sky' | 'none'
  /** The title over the diagram. A part of a diagram has none. */
  heading?: Heading
}

type Placed = Pick<SceneFileProps, 'diagram' | 'geometry' | 'heading'>

/** The space of the diagram, its title above and its legend under it. */
export function wholeBounds({ diagram, geometry: { bounds }, heading }: Placed): Rect {
  const above = heading ? headingHeight(heading) : 0
  return {
    ...bounds,
    y: bounds.y - above,
    h: bounds.h + above + legendHeight(legendOf(diagram)),
  }
}

/** The whole picture, with its margin. */
export function pageOf(picture: Placed): Rect {
  const { x, y, w, h } = wholeBounds(picture)
  return { x: x - MARGIN, y: y - MARGIN, w: w + 2 * MARGIN, h: h + 2 * MARGIN }
}

/** A diagram as a whole SVG, with its title, its legend and a margin: what the exported files are made from. */
export function SceneFile({
  diagram,
  geometry,
  theme,
  assets,
  marks = [],
  background = 'plain',
  heading,
}: SceneFileProps) {
  const page = pageOf({ diagram, geometry, heading })
  const { x, y, w: width, h: height } = page
  const names = (diagram.components ?? []).map(({ name }) => name)
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`${x} ${y} ${width} ${height}`}
      width={width}
      height={height}
    >
      <title>{diagram.title}</title>
      <desc>{names.join(', ')}</desc>
      {background === 'none' ? null : (
        <rect {...{ x, y, width, height }} fill={themes[theme].background.color} />
      )}
      {background === 'sky' ? <Sky page={page} theme={themes[theme]} /> : null}
      <Scene {...{ diagram, geometry, theme, assets }} idPrefix="p" heading={heading} />
      <Legend kinds={legendOf(diagram)} bounds={geometry.bounds} theme={themes[theme]} />
      {marks.map((mark) => (
        <MarkShape key={mark.id} mark={mark} theme={themes[theme]} />
      ))}
    </svg>
  )
}
