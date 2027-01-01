import { useEffect, useRef } from 'react'
import { hasFlowchart, openMermaid } from '@/features/import-mermaid'
import { type CopiedAsset, commands, errorMessage, type ItemId } from '@/ipc'
import { takesKeys } from '@/lib/takes-keys'
import { useAssetStore } from '@/stores/asset-store'
import { useDiagramStore } from '@/stores/diagram-store'
import { useDrawingStore } from '@/stores/drawing-store'
import { loadKit, useKitStore } from '@/stores/kit-store'
import { isMarkSelected, selectMarks, useToolStore } from '../../draw/tool-store'
import { MOST_LEVELS } from '../../groups/make-group'
import type { Send } from '../../panel/hooks/use-save'
import { readClipboard, writeCopied } from '../clipboard'
import { copyOf, fits, pastedItems, pasteMarks, pasteOperations, targetOf } from '../copied'
import { useCopiedStore } from '../copied-store'

interface ClipboardOptions {
  projectId: ItemId
  selection: ItemId[]
  send: Send
  refuse: (reason: string) => void
  /** Selects the new items. */
  onPasted: (ids: ItemId[]) => void
  /** A text that Horizon did not copy, and that is not a flowchart. */
  onText: (text: string) => void
}

/** The drawings that are selected now. */
export const selectedMarks = () =>
  useDrawingStore.getState().marks.filter(({ id }) => isMarkSelected(useToolStore.getState(), id))

/** The images of the open project, as they are drawn now. */
function addedImages(): CopiedAsset[] {
  const icons = useKitStore.getState().list?.icons ?? []
  return Object.entries(useAssetStore.getState().assets).flatMap(([key, asset]) => {
    if (!asset || !key.startsWith('project:')) return []
    const { light, dark } = asset
    const icon = icons.find((icon) => icon.key === key)
    return { id: key, name: icon?.name ?? 'Image', aliases: icon?.aliases ?? [], data: light, dark }
  })
}

/** Copies what is selected, and pastes it in this project or in another one. */
export function useClipboard({
  projectId,
  selection,
  send,
  refuse,
  onPasted,
  onText,
}: ClipboardOptions) {
  const isBusy = useRef(false)

  const paste = async (json: string) => {
    const { diagramId } = useDiagramStore.getState()
    if (isBusy.current) return
    isBusy.current = true
    try {
      const copied = await commands.readCopied(projectId, json)
      const { diagram, diagramId: openId } = useDiagramStore.getState()
      // another project can be open by now
      if (!diagram || openId !== diagramId) return
      const target = targetOf(copied, diagram, selection)
      if (!fits(copied, diagram, target)) {
        return refuse(`groups go at most ${MOST_LEVELS} levels deep`)
      }
      const items = [...copied.groups, ...copied.components]
      if (items.some(({ icon }) => icon?.startsWith('project:'))) void loadKit(projectId)
      const operations = pasteOperations(copied, target)
      const created = operations.length > 0 ? await send(operations) : {}
      if (!created || useDiagramStore.getState().diagramId !== diagramId) return
      const marks = pasteMarks(copied, created)
      const drawing = useDrawingStore.getState()
      if (marks.length > 0) drawing.change([...drawing.marks, ...marks])
      onPasted(pastedItems(copied, created))
      selectMarks(marks.map(({ id }) => id))
    } catch (error) {
      refuse(errorMessage(error))
    } finally {
      isBusy.current = false
    }
  }

  const chosen = () =>
    copyOf(useDiagramStore.getState().diagram ?? {}, selection, selectedMarks(), addedImages())
  /** Answers whether there was something to copy. */
  const copy = () => {
    const copied = chosen()
    if (!copied) return false
    writeCopied(copied).catch((error) => refuse(errorMessage(error)))
    return true
  }
  const duplicate = () => {
    const copied = chosen()
    if (copied) void paste(JSON.stringify(copied))
  }
  const pasteCopied = () => {
    const { copied } = useCopiedStore.getState()
    if (copied) void paste(copied.json)
  }

  const handlePaste = (event: ClipboardEvent) => {
    if (event.defaultPrevented || takesKeys(event.target) || takesKeys(document.activeElement)) {
      return
    }
    const own = readClipboard(event.clipboardData)
    const text = event.clipboardData?.getData('text/plain').trim() ?? ''
    if (!own && text === '') return
    event.preventDefault()
    if (own) void paste(own)
    else if (hasFlowchart(text)) openMermaid(text)
    else onText(text)
  }
  const latest = useRef(handlePaste)
  useEffect(() => {
    latest.current = handlePaste
  })
  useEffect(() => {
    const listener = (event: ClipboardEvent) => latest.current(event)
    window.addEventListener('paste', listener)
    return () => window.removeEventListener('paste', listener)
  }, [])

  return { copy, duplicate, paste: pasteCopied }
}
