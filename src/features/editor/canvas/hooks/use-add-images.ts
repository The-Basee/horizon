import { type DragEvent, useEffect, useRef, useState } from 'react'
import { droppedFiles, importFiles, pastedFiles, useImportStore } from '@/features/kit'
import type { ItemId } from '@/ipc'
import type { Geometry } from '@/layout'
import { useDiagramStore } from '@/stores/diagram-store'
import { around } from '../../add/operations'
import type { Send } from '../../panel/hooks/use-save'
import { takesKeys } from '../../takes-keys'
import { type DropTarget, hintOf, operationsFor, targetAt } from '../drop-target'

interface AddImagesOptions {
  projectId: string
  geometry: Geometry | null
  selection: ItemId[]
  send: Send
  onAdded: (ids: ItemId[]) => void
}

/** Images dropped or pasted on the canvas: they join the project, then the diagram. */
export function useAddImages({ projectId, geometry, selection, send, onAdded }: AddImagesOptions) {
  const [hint, setHint] = useState<string | null>(null)

  const add = async (files: File[] | Promise<File[]>, target: DropTarget) => {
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
    if (files.length === 0) return
    event.preventDefault()
    const { group } = around(useDiagramStore.getState().diagram ?? {}, selection)
    void add(files, { kind: 'components', group })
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

  const targetOf = ({ target, clientY }: DragEvent) =>
    targetAt(target instanceof Element ? target : null, clientY, geometry)
  // during an import, the pointer says that nothing can be dropped
  const isRefused = ({ dataTransfer }: DragEvent) =>
    !dataTransfer.types.includes('Files') || useImportStore.getState().progress !== null

  return {
    /** What a drop would do now. `null` when nothing is held over the canvas. */
    hint,
    onDragOver: (event: DragEvent) => {
      if (isRefused(event)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
      setHint(hintOf(targetOf(event), useDiagramStore.getState().diagram ?? {}))
    },
    onDragLeave: ({ currentTarget, relatedTarget }: DragEvent) => {
      if (!(relatedTarget instanceof Node && currentTarget.contains(relatedTarget))) setHint(null)
    },
    onDrop: (event: DragEvent) => {
      setHint(null)
      if (isRefused(event)) return
      event.preventDefault()
      void add(droppedFiles(event.dataTransfer), targetOf(event))
    },
  }
}
