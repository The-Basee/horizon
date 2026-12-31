import { type RefObject, useEffect, useRef } from 'react'
import { type DroppedFile, events } from '@/ipc'

/** What is under the pointer, and how far it is from the top of the page. */
export type Under = { element: Element; y: number }

interface DropHandlers {
  /** `null` when the files are not held over the area, or not any more. */
  onOver: (under: Under | null) => void
  onDrop: (files: DroppedFile[], under: Under) => void
}

/** Follows the files that a person drags over a part of the page. The system tells them to Rust, and not to the page. */
export function useDroppedFiles(area: RefObject<HTMLElement | null>, handlers: DropHandlers) {
  const last = useRef(handlers)
  useEffect(() => {
    last.current = handlers
  })
  useEffect(() => {
    const listening = events.filesDragged.listen(({ payload }) => {
      if (payload.kind === 'left') return last.current.onOver(null)
      const { x, y } = payload
      const element = document.elementFromPoint(x, y)
      const under = element && area.current?.contains(element) ? { element, y } : null
      if (payload.kind === 'over') return last.current.onOver(under)
      last.current.onOver(null)
      if (under) last.current.onDrop(payload.files, under)
    })
    return () => {
      listening.then(
        (stop) => stop(),
        () => {},
      )
    }
  }, [area])
}
