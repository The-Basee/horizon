import { renderSvg } from '@/features/export'
import { commands, type Drawn, events, type ItemId } from '@/ipc'
import { createLayout, type Geometry, type LayoutClient } from '@/layout'
import { checkLayout } from '@/layout/check/check-layout'
import { drawnPicture } from '@/lib/drawn-picture'
import { loadIcons, useAssetStore } from '@/stores/asset-store'
import { replaceGroups } from '../canvas/old-groups'

/**
 * Draws the diagrams that agents wait for, one after the other. None has to be open, and the window can be hidden.
 * Returns what stops it.
 */
export function followDrawings(): () => void {
  const layout = createLayout()
  let isStopped = false
  let isWorking = false
  let isAsked = false

  const work = async () => {
    // what arrives meanwhile is in the next list
    isAsked = true
    if (isWorking) return
    isWorking = true
    try {
      while (isAsked && !isStopped) {
        isAsked = false
        for (const { id, diagram_id } of await commands.drawingRequests()) {
          const drawn = await draw(diagram_id, layout).catch(() => null)
          if (isStopped) return
          await commands.answerDrawing(id, drawn)
        }
      }
    } catch {
      // the agent is told after its 5 seconds, and the next request starts again
    } finally {
      isWorking = false
    }
  }

  const listening = events.drawingRequested.listen(() => void work())
  // one that arrived before the page was there
  listening.then(work, () => {})
  return () => {
    isStopped = true
    layout.close()
    listening.then(
      (stop) => stop(),
      () => {},
    )
  }
}

/** The diagram as it is saved now. `null` when it has no place. */
async function draw(diagramId: ItemId, layout: LayoutClient): Promise<Drawn | null> {
  const [view, marks] = await Promise.all([
    commands.getDiagram(diagramId),
    commands.getDrawing(diagramId),
  ])
  const { diagram, revision, geometry: saved, previous } = view
  // an icon that is not found is a letter
  await loadIcons(diagram)
  let geometry: Geometry
  let isRough: boolean | undefined
  if (saved) {
    geometry = JSON.parse(saved)
  } else {
    const last = previous && { ...previous, geometry: JSON.parse(previous.geometry) }
    const result = await layout.layout(diagram, revision, last)
    if (!result.ok) return null
    geometry = result.geometry
    isRough = result.isRough
    if (!isRough) {
      // not saved: it is computed again the next time
      await commands.saveLayout(diagramId, revision, JSON.stringify(geometry)).catch(() => {})
    }
  }
  if (diagram.groups?.length) {
    await replaceGroups(diagramId, revision, { diagram, geometry }, isRough)
    return draw(diagramId, layout)
  }
  const { assets } = useAssetStore.getState()
  return {
    revision,
    svg: await renderSvg({ ...drawnPicture({ diagram, geometry }, marks), theme: 'dark', assets }),
    defects: checkLayout(diagram, geometry).defects.map(({ code, items }) => ({ code, items })),
  }
}
