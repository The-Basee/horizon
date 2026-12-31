import { Plus } from 'lucide-react'
import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ItemId } from '@/ipc'
import { takesKeys } from '@/lib/takes-keys'
import { endDrop } from '../draw/drop'
import { useToolStore } from '../draw/tool-store'
import type { Apply } from '../panel/hooks/use-save'
import { AddBox } from './add-box'
import { frameOf, placeBox } from './place'

interface AddComponentProps {
  projectId: string
  selection: ItemId[]
  apply: Apply
  /** The canvas: the box stays inside it, and gives it the focus back. */
  pane: RefObject<HTMLDivElement | null>
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  onAdded: (id: ItemId) => void
  /** The other tools of the canvas, beside the button. */
  children?: ReactNode
}

/** The Add button of the canvas, its keys, and the box that they or an arrow without a target open. */
export function AddComponent({
  projectId,
  selection,
  apply,
  pane,
  isOpen: isAsked,
  onOpenChange,
  onAdded,
  children,
}: AddComponentProps) {
  const isOpen = useToolStore(({ dropped }) => dropped !== null) || isAsked
  const close = () => {
    endDrop()
    onOpenChange(false)
  }
  // measured when the box opens, then kept: adding several components does not move it
  const place = useRef<{ x: number; y: number } | null>(null)
  const anchor = useRef({
    getBoundingClientRect: () => {
      const canvas = frameOf(pane.current ? [pane.current] : [])
      const selected = pane.current?.querySelectorAll('.react-flow__node.selected') ?? []
      const { dropped } = useToolStore.getState()
      const beside = dropped ? { ...dropped.at, w: 0, h: 0 } : frameOf(selected)
      place.current ??= canvas && placeBox(beside, canvas)
      return new DOMRect(place.current?.x, place.current?.y)
    },
  })
  useLayoutEffect(() => {
    if (isOpen) place.current = null
  }, [isOpen])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { target, key, metaKey, ctrlKey, altKey } = event
      if (event.defaultPrevented || metaKey || ctrlKey || altKey || takesKeys(target)) return
      // the character and not the key: "/" needs Shift on a French keyboard
      if (key.toLowerCase() !== 'a' && key !== '/') return
      // or the letter is typed in the box
      event.preventDefault()
      onOpenChange(true)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onOpenChange])

  return (
    <Popover open={isOpen} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <PopoverAnchor virtualRef={anchor} />
      <div className="pointer-events-none absolute inset-x-0 bottom-5 z-10 flex justify-center px-16 @min-[860px]:px-36">
        <div className="pointer-events-auto relative flex flex-wrap justify-center gap-1.5 rounded-xl border bg-popover p-1.5">
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Add a component"
              title="Add a component (A)"
              className="aria-expanded:bg-accent"
            >
              <Plus />
            </Button>
          </PopoverTrigger>
          {children}
        </div>
      </div>
      <PopoverContent
        aria-label="Add a component"
        side="right"
        align="start"
        sideOffset={0}
        collisionBoundary={pane.current}
        collisionPadding={16}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // a click outside has already put the focus somewhere
          if (document.activeElement === document.body) pane.current?.focus()
        }}
        // gone at once: a box that fades out still takes the keys
        className="data-closed:animate-none! w-79 rounded-xl border p-0 shadow-2xl ring-0"
      >
        <AddBox
          projectId={projectId}
          selection={selection}
          apply={apply}
          onAdded={onAdded}
          onClose={close}
        />
      </PopoverContent>
    </Popover>
  )
}
