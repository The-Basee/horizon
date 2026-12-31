import type { Diagram, Mark } from '@/ipc'
import type { Geometry, Rect } from '@/layout'
import { MarkShape } from './mark-shape.tsx'
import type { Assets } from './picture.tsx'
import { Scene } from './scene.tsx'
import { Sky } from './sky.tsx'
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
  /** With `none`, what is behind the picture is seen. */
  background?: 'plain' | 'sky' | 'none'
  /** A part of a diagram has no title: it could be longer than the part. */
  hasTitle?: boolean
}

/** The whole picture: the diagram, its title and the margin. */
export function pageOf({
  diagram,
  geometry: { bounds },
  hasTitle = true,
}: Pick<SceneFileProps, 'diagram' | 'geometry' | 'hasTitle'>): Rect {
  const { x, y, w, h } = bounds
  const top = (hasTitle ? titleHeight(diagram) : 0) + MARGIN
  return { x: x - MARGIN, y: y - top, w: w + 2 * MARGIN, h: h + top + MARGIN }
}

/** A diagram as a whole SVG, with its title and a margin: what the exported files are made from. */
export function SceneFile({
  diagram,
  geometry,
  theme,
  assets,
  marks = [],
  background = 'plain',
  hasTitle = true,
}: SceneFileProps) {
  const page = pageOf({ diagram, geometry, hasTitle })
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
      <Scene {...{ diagram, geometry, theme, assets }} idPrefix="p" hasTitle={hasTitle} />
      {marks.map((mark) => (
        <MarkShape key={mark.id} mark={mark} theme={themes[theme]} />
      ))}
    </svg>
  )
}
