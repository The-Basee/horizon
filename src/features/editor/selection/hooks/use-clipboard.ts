import { useEffect, useRef } from 'react'
import { hasFlowchart, openMermaid } from '@/features/import-mermaid'
import { type Diagram, errorMessage, type ItemId } from '@/ipc'
import { takesKeys } from '@/lib/takes-keys'
import { useDiagramStore } from '@/stores/diagram-store'
import { useDrawingStore } from '@/stores/drawing-store'
import { isMarkSelected, selectMarks, useToolStore } from '../../draw/tool-store'
import { MOST_LEVELS } from '../../groups/make-group'
import type { Send } from '../../panel/hooks/use-save'
import {
  type Copied,
  copyOf,
  fits,
  pastedItems,
  pasteMarks,
  pasteOperations,
  targetOf,
} from '../copied'
import { isCopied, useCopiedStore } from '../copied-store'
import { copyImages } from '../copy-images'

interface ClipboardOptions {
  projectId: ItemId
  selection: ItemId[]
  send: Send
  refuse: (reason: string) => void
  /** Selects the new items. */
  onPasted: (ids: ItemId[]) => void
}

/** The drawings that are selected now. */
export const selectedMarks = () =>
  useDrawingStore.getState().marks.filter(({ id }) => isMarkSelected(useToolStore.getState(), id))

/** Copies what is selected, and pastes it in this project or in another one. */
export function useClipboard({ projectId, selection, send, refuse, onPasted }: ClipboardOptions) {
  const isBusy = useRef(false)

  const paste = async (copied: Copied) => {
    const { diagram, diagramId } = useDiagramStore.getState()
    if (!diagram || isBusy.current) return
    const target = targetOf(copied, diagram, selection)
    if (!fits(copied, diagram, target)) {
      return refuse(`groups go at most ${MOST_LEVELS} levels deep`)
    }
    isBusy.current = true
    try {
      const isElsewhere = copied.projectId !== projectId
      const images = isElsewhere ? await copyImages(copied, projectId) : null
      // another project can be open by now
      if (useDiagramStore.getState().diagramId !== diagramId) return
      const operations = pasteOperations(copied, target, (icon) =>
        images && icon?.startsWith('project:') ? images.get(icon) : icon,
      )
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

  const chosen = (diagram: Diagram | null) =>
    copyOf(projectId, diagram ?? {}, selection, selectedMarks())
  /** Answers whether there was something to copy. */
  const copy = () => {
    const copied = chosen(useDiagramStore.getState().diagram)
    if (!copied) return false
    useCopiedStore.setState({ copied })
    navigator.clipboard.writeText(copied.text).catch((error) => refuse(errorMessage(error)))
    return true
  }
  const duplicate = () => {
    const copied = chosen(useDiagramStore.getState().diagram)
    if (copied) void paste(copied)
  }
  const pasteCopied = () => {
    const { copied } = useCopiedStore.getState()
    if (copied) void paste(copied)
  }

  const handlePaste = (event: ClipboardEvent) => {
    if (event.defaultPrevented || takesKeys(event.target) || takesKeys(document.activeElement)) {
      return
    }
    const text = event.clipboardData?.getData('text/plain') ?? ''
    if (text === '') return
    if (isCopied(text)) {
      event.preventDefault()
      pasteCopied()
    } else if (hasFlowchart(text)) {
      event.preventDefault()
      openMermaid(text)
    }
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
