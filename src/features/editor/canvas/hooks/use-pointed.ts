import { type RefObject, useEffect, useState } from 'react'
import type { ItemId } from '@/ipc'

const itemOf = (target: EventTarget | null) =>
  target instanceof Element
    ? (target.closest<HTMLElement>('.react-flow__node')?.dataset.id ?? null)
    : null

/** The item under the pointer, then the one that the keyboard is on. */
export function usePointed(
  pane: RefObject<HTMLElement | null>,
  isMoving: boolean,
): (ItemId | null)[] {
  const [under, setUnder] = useState<ItemId | null>(null)
  const [focused, setFocused] = useState<ItemId | null>(null)

  useEffect(() => {
    const element = pane.current
    if (!element) return
    const stop = new AbortController()
    const options = { signal: stop.signal }
    element.addEventListener('pointerover', ({ target }) => setUnder(itemOf(target)), options)
    element.addEventListener('pointerleave', () => setUnder(null), options)
    element.addEventListener(
      'focusin',
      ({ target }) => {
        // a click gives the focus too, and the pointer then leaves
        const isWithKeys = target instanceof Element && target.matches(':focus-visible')
        setFocused(isWithKeys ? itemOf(target) : null)
        // the pointer may rest where it was left: what came last counts
        if (isWithKeys) setUnder(null)
      },
      options,
    )
    element.addEventListener('focusout', () => setFocused(null), options)
    return () => stop.abort()
  }, [pane])

  useEffect(() => {
    // Escape hides it until another item is pointed at. During a move, it is for the move.
    if (isMoving) return
    const handleKeyDown = ({ key }: KeyboardEvent) => {
      if (key !== 'Escape') return
      setUnder(null)
      setFocused(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isMoving])

  return [under, focused]
}
