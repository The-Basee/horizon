import { useReactFlow, useShallow, useViewportStore } from '@xyflow/react'
import { useEffect } from 'react'
import type { Rect } from '@/layout'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { TIDY_MS } from '../canvas/hooks/use-movement'
import { DURATION_MS, fitTo, isInView } from '../canvas/viewport'

/** Shows the whole diagram once it is in place, only when a part of it is out of view. Inside React Flow. */
export function FitAfterTidy({ bounds }: { bounds: Rect }) {
  const { getViewport, setViewport } = useReactFlow()
  const pane = useViewportStore(useShallow(({ width, height }) => ({ width, height })))

  useEffect(() => {
    const isStill = prefersReducedMotion()
    const timer = setTimeout(
      () => {
        if (!isInView(bounds, getViewport(), pane))
          void setViewport(fitTo(bounds, pane), { duration: isStill ? 0 : DURATION_MS })
      },
      isStill ? 0 : TIDY_MS,
    )
    return () => clearTimeout(timer)
  }, [bounds, pane, getViewport, setViewport])

  return null
}
