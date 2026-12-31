/** Follows the pointer that was just pressed, even out of what it pressed. Escape or another gesture cancels. */
export function followPointer(
  { pointerId }: { pointerId: number },
  onMove: (event: PointerEvent) => void,
  onEnd: (isCancelled: boolean) => void,
) {
  const stop = new AbortController()
  const { signal } = stop
  const end = (isCancelled: boolean) => {
    stop.abort()
    onEnd(isCancelled)
  }
  const isSame = (event: PointerEvent) => event.pointerId === pointerId
  window.addEventListener('pointermove', (event) => isSame(event) && onMove(event), { signal })
  window.addEventListener('pointerup', (event) => isSame(event) && end(false), { signal })
  window.addEventListener('pointercancel', (event) => isSame(event) && end(true), { signal })
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      end(true)
    },
    { signal, capture: true },
  )
}
