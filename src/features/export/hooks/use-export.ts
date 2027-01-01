import { useCallback, useState } from 'react'
import { type Choices, commands, errorMessage } from '@/ipc'
import { toMermaid } from '@/lib/to-mermaid'
import { useAssetStore } from '@/stores/asset-store'
import type { Drawn } from '../lib/crop'
import { renderSvg } from '../render-svg'

export type Outcome = {
  text: string
  isProblem?: boolean
  /** The file that can be shown in its folder. */
  file?: string
}

const missingText = (missing: string[]) =>
  missing.length > 0 ? ` These characters are drawn as an empty box: ${missing.join(' ')}` : ''

/** Makes a file or an image of a picture, one at a time, and says how it went. */
export function useExport() {
  const [isWorking, setIsWorking] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  const run = useCallback(async (work: () => Promise<Outcome>) => {
    setIsWorking(true)
    setOutcome(null)
    try {
      setOutcome(await work())
    } catch (error) {
      const message = errorMessage(error)
      setOutcome({ text: message.charAt(0).toUpperCase() + message.slice(1), isProblem: true })
    } finally {
      setIsWorking(false)
    }
  }, [])

  const svgOf = (picture: Drawn, { has_sky }: Choices) =>
    renderSvg({
      ...picture,
      theme: 'dark',
      assets: useAssetStore.getState().assets,
      background: has_sky ? 'sky' : 'none',
    })

  return {
    isWorking,
    outcome,
    say: setOutcome,
    save: (picture: Drawn, choices: Choices) =>
      run(async () => {
        const svg = await svgOf(picture, choices)
        const { name, missing, page_scale } = await commands.exportDiagram(
          svg,
          choices.format,
          choices.size,
        )
        const smaller =
          (page_scale ?? 1) < 1 ? ' The page was made smaller: no PDF is so long.' : ''
        return { text: `Saved as ${name}.${smaller}${missingText(missing)}`, file: name }
      }),
    /** `warning` is what the person has not read yet. */
    copy: (picture: Drawn, choices: Choices, warning?: string | null) =>
      run(async () => {
        const missing = await commands.copyPicture(await svgOf(picture, choices), choices.size)
        return { text: `Image copied.${warning ? ` ${warning}` : ''}${missingText(missing)}` }
      }),
    copyMermaid: ({ diagram }: Drawn) =>
      run(async () => {
        await navigator.clipboard.writeText(toMermaid(diagram))
        return { text: 'Mermaid copied. It has no icons, no places and no drawing.' }
      }),
    show: (file: string) =>
      run(async () => {
        await commands.showInFolder(file)
        return { text: `Saved as ${file}.`, file }
      }),
  }
}
