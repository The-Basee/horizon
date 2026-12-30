import { useReactFlow, useShallow, useViewportStore } from '@xyflow/react'
import { Maximize, Scan } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { Button } from '@/components/ui/button'
import type { Rect } from '@/layout'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { type Command, useCommands } from '@/stores/command-store'
import { fitTo } from './viewport'

const DURATION_MS = 200

/** The zoom at the bottom, its shortcuts and its commands. Inside React Flow, whose view it moves. */
export function ViewControls({ bounds }: { bounds: Rect }) {
  const { setViewport, getViewport, zoomTo } = useReactFlow()
  const zoom = useViewportStore(({ transform }) => Math.round(transform[2] * 100))
  const pane = useViewportStore(useShallow(({ width, height }) => ({ width, height })))

  // the middle of the view stays in the middle when the window changes its size
  const before = useRef(pane)
  useEffect(() => {
    const { width, height } = before.current
    before.current = pane
    if (width === 0 || height === 0) return
    const { x, y, zoom } = getViewport()
    void setViewport({ x: x + (pane.width - width) / 2, y: y + (pane.height - height) / 2, zoom })
  }, [pane, getViewport, setViewport])

  const actions = useMemo(() => {
    const movement = () => ({ duration: prefersReducedMotion() ? 0 : DURATION_MS })
    return {
      fit: () => void setViewport(fitTo(bounds, pane), movement()),
      realSize: () => void zoomTo(1, movement()),
    }
  }, [bounds, pane, setViewport, zoomTo])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { target, code, shiftKey, metaKey, ctrlKey, altKey } = event
      if (!shiftKey || metaKey || ctrlKey || altKey) return
      if (target instanceof Element && target.closest('input, textarea, [contenteditable]')) return
      // the key and not its character, which changes from one keyboard to another
      if (code === 'Digit1') actions.fit()
      if (code === 'Digit0') actions.realSize()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [actions])

  useCommands(
    useMemo<Command[]>(
      () => [
        {
          id: 'fit-to-screen',
          label: 'Fit to screen',
          group: 'Actions',
          icon: Maximize,
          run: actions.fit,
        },
        {
          id: 'zoom-100',
          label: 'Zoom to 100%',
          group: 'Actions',
          icon: Scan,
          run: actions.realSize,
        },
      ],
      [actions],
    ),
  )

  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={`Zoom ${zoom}%, go to 100%`}
      title="Zoom to 100% (Shift+0)"
      onClick={actions.realSize}
      className="absolute end-3 bottom-6 z-10 px-3 text-xs"
    >
      {zoom}%
    </Button>
  )
}
