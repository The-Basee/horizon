import { useReactFlow, useShallow, useViewportStore } from '@xyflow/react'
import { ChevronDown, Maximize, Scan, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Rect } from '@/layout'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { takesKeys } from '@/lib/takes-keys'
import { type Command, useCommands } from '@/stores/command-store'
import { DURATION_MS, fitTo, isFitted, SMALLEST_AT_OPENING } from './viewport'

const ZOOM_STEP = 1.25
/** With Shift: the arrows alone are for the selection (E2.6). How far the view goes, on the screen. */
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

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { target, code, key, shiftKey, metaKey, ctrlKey, altKey } = event
      if (altKey || takesKeys(target)) return
      const isWithCtrl = metaKey || ctrlKey
      // an open menu has already used its arrows
      const step = shiftKey && !isWithCtrl && !event.defaultPrevented ? PAN[key] : undefined
      // the key and not its character, which changes from one keyboard to another
      if (shiftKey && !isWithCtrl && code === 'Digit1') actions.fit()
      // T alone is the text
      else if (shiftKey && !isWithCtrl && key.toLowerCase() === 't') {
        if (!event.repeat) onTidyUp?.()
      } else if (isWithCtrl ? key === '0' : shiftKey && code === 'Digit0') actions.realSize()
      // here the character: "+" is on another key on each keyboard, and is "=" without Shift on many
      else if (key === '+' || key === '=') actions.zoomIn()
      else if (key === '-') actions.zoomOut()
      else if (step) {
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
          run: actions.fit,
        },
        {
          id: 'zoom-100',
          label: 'Zoom to 100%',
          group: 'Actions',
          icon: Scan,
          run: actions.realSize,
        },
        {
          id: 'zoom-in',
          label: 'Zoom in',
          group: 'Actions',
          icon: ZoomIn,
          run: actions.zoomIn,
        },
        {
          id: 'zoom-out',
          label: 'Zoom out',
          group: 'Actions',
          icon: ZoomOut,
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
        title="Let Horizon place everything again, around what is pinned (Shift+T)"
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
        title={
          'Zoom to 100% (Shift+0)\nZoom in and out: + and -, or Ctrl and the wheel\nMove: Shift+arrows'
        }
        onClick={actions.realSize}
        className="px-3 text-xs"
      >
        {zoom}%
      </Button>
    </div>
  )
}
