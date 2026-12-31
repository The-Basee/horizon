import { useViewportStore, ViewportPortal } from '@xyflow/react'
import { useMemo, useState } from 'react'
import type { ItemId, Mark, Point } from '@/ipc'
import { followTargets, targetsOf } from '@/scene/attach'
import { useDrawingStore } from '@/stores/drawing-store'
import type { Picture } from '../canvas/to-flow'
import { carried, put } from './edit'
import { HandArea } from './hand-area'
import { rectOf } from './item-at'
import { ItemOutline } from './item-outline'
import { MarkItem } from './mark-item'
import { MarkOutline } from './mark-outline'
import { SelectedMark } from './selected-mark'
import { Sketch } from './sketch'
import { TextWriter } from './text-writer'
import { useToolStore } from './tool-store'

/** Over the components, whose layers stop at 1002. */
const LAYER = { zIndex: 1100 }
/** The width on the screen that takes the pointer: a line alone is too thin. */
const TOUCH = 16

interface DrawLayerProps {
  picture: Picture
  /** A drag moves the board: the hand, or Space. */
  isHand: boolean
  /** How far the drawings that are selected with components are now, while these are moved. */
  movedBy: Point | null
  /** The selection of components leaves when a drawing is taken. */
  onTake: () => void
  /** An arrow went from one item to another. */
  onLink: (from: ItemId, to: ItemId) => void
  /** The text tool was used on an item. */
  onWriteOn: (id: ItemId) => void
}

/** What the person draws and writes. Inside React Flow, so that it moves and zooms with the diagram. */
export function DrawLayer({ picture, isHand, movedBy, onTake, onLink, onWriteOn }: DrawLayerProps) {
  const marks = useDrawingStore((state) => state.marks)
  const { tool, selectedId, markIds, linkFrom, writing, dropped } = useToolStore()
  /** What the pointer draws, moves or bends now. Saved when it is released. */
  const [draft, setDraft] = useState<Mark | null>(null)
  // by powers of 2: every drawing would be made again at each step of a zoom
  const touch = useViewportStore(
    ({ transform }) => TOUCH / 2 ** Math.round(Math.log2(transform[2])),
  )
  const placed = movedBy
    ? marks.map((mark) => (markIds.includes(mark.id) ? carried(mark, movedBy) : mark))
    : marks
  const kept = dropped?.mark ? put(placed, dropped.mark) : placed
  const drawn = draft ? put(kept, draft) : kept
  const targets = useMemo(() => targetsOf(drawn, picture.geometry), [drawn, picture.geometry])
  const shown = followTargets(drawn, targets).filter(({ id }) => id !== writing?.id)
  const linkRect = linkFrom ? rectOf(picture.geometry, linkFrom) : undefined
  const selected = shown.find(({ id }) => id === selectedId)

  return (
    <ViewportPortal>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset cannot hold a drawing */}
      <svg
        role="group"
        aria-label="Drawing"
        width={1}
        height={1}
        className="absolute start-0 top-0 overflow-visible"
        style={LAYER}
      >
        {shown.map((mark) => (
          <MarkItem key={mark.id} mark={mark} touch={touch} onDraft={setDraft} onTake={onTake} />
        ))}
        {shown.map((mark) =>
          markIds.includes(mark.id) ? <MarkOutline key={mark.id} mark={mark} /> : null,
        )}
        {selected ? <SelectedMark mark={selected} targets={targets} onDraft={setDraft} /> : null}
        {isHand ? <HandArea /> : null}
        {tool === 'select' || tool === 'hand' ? null : (
          <Sketch
            tool={tool}
            picture={picture}
            targets={targets}
            onDraft={setDraft}
            onLink={onLink}
            onWriteOn={onWriteOn}
          />
        )}
        {linkRect ? <ItemOutline rect={linkRect} /> : null}
      </svg>
      {writing ? <TextWriter key={writing.id} mark={writing} /> : null}
    </ViewportPortal>
  )
}
