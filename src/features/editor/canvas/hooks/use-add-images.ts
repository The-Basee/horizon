import { type RefObject, useEffect, useRef, useState } from 'react'
import {
  type ImageFile,
  importFiles,
  pastedFiles,
  type Under,
  useDroppedFiles,
  useImportStore,
} from '@/features/kit'
import type { ItemId } from '@/ipc'
import type { Geometry } from '@/layout'
import { takesKeys } from '@/lib/takes-keys'
import { useDiagramStore } from '@/stores/diagram-store'
import { around } from '../../add/operations'
import type { Send } from '../../panel/hooks/use-save'
import { type DropTarget, hintOf, operationsFor, targetAt } from '../drop-target'

interface AddImagesOptions {
  /** The canvas on the page. */
  pane: RefObject<HTMLElement | null>
  projectId: string
  geometry: Geometry | null
  selection: ItemId[]
  send: Send
  onAdded: (ids: ItemId[]) => void
}

/**
 * Images dropped or pasted on the canvas: they join the project, then the diagram. Answers what a drop would do now,
 * or `null` when nothing is held over the canvas.
 */
export function useAddImages({
  pane,
  projectId,
  geometry,
  selection,
  send,
  onAdded,
}: AddImagesOptions): string | null {
  const [hint, setHint] = useState<string | null>(null)

  const add = async (files: ImageFile[], target: DropTarget) => {
    const operations = operationsFor(target, await importFiles(projectId, files))
    // another diagram can be open by now
    if (operations.length === 0 || !isOpen.current) return
    const created = Object.values((await send(operations))?.created ?? {})
    if (created.length > 0) onAdded(created)
  }

  const isOpen = useRef(true)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])

  const handlePaste = (event: ClipboardEvent) => {
    if (event.defaultPrevented || takesKeys(event.target) || takesKeys(document.activeElement)) {
      return
    }
    const files = pastedFiles(event.clipboardData)
    if (!files) return
    event.preventDefault()
    const { group } = around(useDiagramStore.getState().diagram ?? {}, selection)
    void files.then((images) => add(images, { kind: 'components', group }))
  }
  const lastPaste = useRef(handlePaste)
  useEffect(() => {
    lastPaste.current = handlePaste
  })
  useEffect(() => {
    const listener = (event: ClipboardEvent) => lastPaste.current(event)
    window.addEventListener('paste', listener)
    return () => window.removeEventListener('paste', listener)
  }, [])

  const targetOf = ({ element, y }: Under) => targetAt(element, y, geometry)
  useDroppedFiles(pane, {
    onOver: (under) => {
      // one import at a time
      const isRefused = !under || useImportStore.getState().progress !== null
      setHint(isRefused ? null : hintOf(targetOf(under), useDiagramStore.getState().diagram ?? {}))
    },
    onDrop: (files, under) => void add(files, targetOf(under)),
  })

  return hint
}
