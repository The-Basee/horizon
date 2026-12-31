import { useReactFlow, useShallow, useViewportStore } from '@xyflow/react'
import { ChevronDown, Maximize, Scan, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Rect } from '@/layout'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { asksFor, isShortcut, keysOf, withKeys } from '@/lib/shortcuts'
import { takesKeys } from '@/lib/takes-keys'
import { type Command, useCommands } from '@/stores/command-store'
import { DURATION_MS, fitTo, isFitted, SMALLEST_AT_OPENING } from './viewport'

const ZOOM_STEP = 1.25
/** With Shift: the arrows alone are for the selection. How far the view goes, on the screen. */
const PAN: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -80, y: 0 },
  ArrowRight: { x: 80, y: 0 },
  ArrowUp: { x: 0, y: -80 },
  ArrowDown: { x: 0, y: 80 },
}

interface ViewControlsProps {
  bounds: Rect
  /** The size that the first view was made for. */
  openedAt: { width: number; height: number }
  /** Places everything again around what is pinned. `null` when there is nothing to place. */
  onTidyUp: (() => void) | null
  /** The same, and releases what is pinned. `null` when nothing is. */
  onRelease: (() => void) | null
}

/** The zoom at the bottom, its shortcuts and its commands. Inside React Flow, whose view it moves. */
export function ViewControls({ bounds, openedAt, onTidyUp, onRelease }: ViewControlsProps) {
  const { setViewport, getViewport, zoomTo } = useReactFlow()
  const zoom = useViewportStore(({ transform }) => Math.round(transform[2] * 100))
  const pane = useViewportStore(useShallow(({ width, height }) => ({ width, height })))

  // when the window changes its size, a diagram that is whole stays whole, and another view keeps its middle
  const before = useRef(openedAt)
  const isOpening = useRef(true)
  useEffect(() => {
    // not measured yet
    if (pane.width === 0 || pane.height === 0) return
    const old = before.current
    const { width, height } = old
    const isFirst = isOpening.current
    before.current = pane
    isOpening.current = false
    if (width === 0 || height === 0 || (width === pane.width && height === pane.height)) return
    // at first, the details panel arrived together with the canvas, and took a part of its width
    if (isFirst || isFitted(getViewport(), bounds, old)) {
      void setViewport(fitTo(bounds, pane, SMALLEST_AT_OPENING))
      return
    }
    const { x, y, zoom } = getViewport()
    void setViewport({ x: x + (pane.width - width) / 2, y: y + (pane.height - height) / 2, zoom })
  }, [pane, bounds, getViewport, setViewport])

  const actions = useMemo(() => {
    const movement = () => ({ duration: prefersReducedMotion() ? 0 : DURATION_MS })
    return {
      fit: () => void setViewport(fitTo(bounds, pane), movement()),
      realSize: () => void zoomTo(1, movement()),
      // the steps are not animated: a key that is held would start again from halfway
      zoomIn: () => void zoomTo(getViewport().zoom * ZOOM_STEP),
      zoomOut: () => void zoomTo(getViewport().zoom / ZOOM_STEP),
      pan: (step: { x: number; y: number }) => {
        const { x, y, zoom } = getViewport()
        void setViewport({ x: x - step.x, y: y - step.y, zoom })
      },
    }
  }, [bounds, pane, getViewport, setViewport, zoomTo])

  useLayoutEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // not `asksFor`: with Ctrl, these keys are already kept from the page
      if (takesKeys(event.target)) return
      const step = asksFor(event, 'pan') ? PAN[event.key] : undefined
      if (isShortcut(event, 'fit')) actions.fit()
      else if (isShortcut(event, 'realSize')) actions.realSize()
      else if (isShortcut(event, 'zoomIn')) actions.zoomIn()
      else if (isShortcut(event, 'zoomOut')) actions.zoomOut()
      else if (asksFor(event, 'tidyUp')) {
        if (!event.repeat) onTidyUp?.()
      } else if (step) {
        event.preventDefault()
        actions.pan(step)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [actions, onTidyUp])

  useCommands(
    useMemo<Command[]>(
      () => [
        {
          id: 'fit-to-screen',
          label: 'Fit to screen',
          group: 'Actions',
          icon: Maximize,
          shortcut: 'fit',
          run: actions.fit,
        },
        {
          id: 'zoom-100',
          label: 'Zoom to 100%',
          group: 'Actions',
          icon: Scan,
          shortcut: 'realSize',
          run: actions.realSize,
        },
        {
          id: 'zoom-in',
          label: 'Zoom in',
          group: 'Actions',
          icon: ZoomIn,
          shortcut: 'zoomIn',
          run: actions.zoomIn,
        },
        {
          id: 'zoom-out',
          label: 'Zoom out',
          group: 'Actions',
          icon: ZoomOut,
          shortcut: 'zoomOut',
          run: actions.zoomOut,
        },
      ],
      [actions],
    ),
  )

  return (
    <div className="absolute end-3 bottom-6 z-10 flex">
      <Button
        variant="ghost"
        size="sm"
        title={withKeys('Let Horizon place everything again, around what is pinned', 'tidyUp')}
        disabled={!onTidyUp}
        onClick={() => onTidyUp?.()}
        className="px-3 text-xs"
      >
        Tidy up
      </Button>
      {onRelease ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="More ways to tidy up">
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-auto">
            <DropdownMenuItem onSelect={onRelease}>Tidy up and unpin all</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Zoom ${zoom}%, go to 100%`}
        title={`${withKeys('Zoom to 100%', 'realSize')}\nZoom in and out: ${keysOf('zoomIn')} and ${keysOf('zoomOut')}, or Ctrl and the wheel\nMove: ${keysOf('pan')}`}
        onClick={actions.realSize}
        className="px-3 text-xs"
      >
        {zoom}%
      </Button>
    </div>
  )
}
