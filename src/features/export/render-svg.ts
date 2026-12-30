import { type ComponentProps, createElement } from 'react'
import { SceneFile } from '@/scene/scene-file'

/** The SVG text that `commands.exportDiagram` turns into a file. What draws it is loaded with the first export. */
export async function renderSvg(drawing: ComponentProps<typeof SceneFile>): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server')
  return renderToStaticMarkup(createElement(SceneFile, drawing))
}
