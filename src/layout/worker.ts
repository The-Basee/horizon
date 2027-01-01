import tokens from '../../docs/design/tokens.json'
import type { LayoutAnswer, LayoutQuestion } from './client.ts'
import { connectElk, type Elk } from './elk.ts'
import { placeDiagram } from './engine.ts'
import { waitForFonts } from './font-wait.ts'
import { fontFamilies, loadFonts } from './fonts.ts'
import { textMeasure } from './measure.ts'

// the page's types do not describe a worker
const scope = globalThis as unknown as {
  fonts: FontFaceSet
  postMessage: (answer: LayoutAnswer) => void
  onmessage: (event: MessageEvent<LayoutQuestion | { elk: MessagePort }>) => void
}

/** The first message brings it: see `startWorker`. */
let elk: Elk | undefined
const context = new OffscreenCanvas(1, 1).getContext('2d')

const fonts = waitForFonts(loadFonts(scope.fonts))

scope.onmessage = async ({ data }) => {
  if ('elk' in data) {
    elk = connectElk(data.elk)
    return
  }
  const { request, diagram, ...options } = data
  await fonts.ready
  const isRough = fonts.isLate()
  fonts.onLate(() => scope.postMessage({ kind: 'fonts_ready' }))
  try {
    if (!elk) throw new Error('no engine')
    if (!context) throw new Error('no canvas to measure the texts')
    // a new one each time, so that no width measured without the fonts is kept
    const measure = textMeasure(context, fontFamilies, tokens)
    const geometry = await placeDiagram(diagram, { ...options, elk, measure, tokens })
    scope.postMessage({ kind: 'result', request, result: { ok: true, geometry, isRough } })
  } catch (error) {
    const detail = error instanceof Error ? error.message : JSON.stringify(error)
    const result = { ok: false, code: 'LAYOUT_FAILED', detail } as const
    scope.postMessage({ kind: 'result', request, result })
  }
}
