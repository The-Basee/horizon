import { useReactFlow, useShallow, useViewportStore } from '@xyflow/react'
import { useEffect } from 'react'
import type { Rect } from '@/layout'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { DURATION_MS, reveal } from './viewport'

interface RevealProps {
  rect: Rect
  onDone: () => void
}

/** Brings a new item into view, once. Inside React Flow, whose view it moves. */
export function Reveal({ rect, onDone }: RevealProps) {
  const { getViewport, setViewport } = useReactFlow()
  const pane = useViewportStore(useShallow(({ width, height }) => ({ width, height })))

  useEffect(() => {
    // not measured yet
    if (pane.width === 0 || pane.height === 0) return
    const next = reveal(rect, getViewport(), pane)
    if (next) void setViewport(next, { duration: prefersReducedMotion() ? 0 : DURATION_MS })
    onDone()
  }, [rect, pane, onDone, getViewport, setViewport])

  return null
}
