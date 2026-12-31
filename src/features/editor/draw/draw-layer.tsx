import { useViewportStore, ViewportPortal } from '@xyflow/react'
import { useState } from 'react'
import type { Mark } from '@/ipc'
import { useDrawingStore } from '@/stores/drawing-store'
import { put } from './edit'
import { MarkItem } from './mark-item'
import { SelectedMark } from './selected-mark'
import { Sketch } from './sketch'
import { TextWriter } from './text-writer'
import { useToolStore } from './tool-store'

/** Over the components, whose layers stop at 1002. */
const LAYER = { zIndex: 1100 }
/** The width on the screen that takes the pointer: a line alone is too thin. */
const TOUCH = 16

interface DrawLayerProps {
  /** The selection of components leaves when a drawing is taken. */
  onTake: () => void
}

/** What the person draws and writes. Inside React Flow, so that it moves and zooms with the diagram. */
export function DrawLayer({ onTake }: DrawLayerProps) {
  const marks = useDrawingStore((state) => state.marks)
  const { tool, selectedId, writing } = useToolStore()
  /** What the pointer draws, moves or bends now. Saved when it is released. */
  const [draft, setDraft] = useState<Mark | null>(null)
  // by powers of 2: every drawing would be made again at each step of a zoom
  const touch = useViewportStore(
    ({ transform }) => TOUCH / 2 ** Math.round(Math.log2(transform[2])),
  )
  const shown = (draft ? put(marks, draft) : marks).filter(({ id }) => id !== writing?.id)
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
        {selected ? <SelectedMark mark={selected} onDraft={setDraft} /> : null}
        {tool === 'select' ? null : <Sketch tool={tool} onDraft={setDraft} />}
      </svg>
      {writing ? <TextWriter key={writing.id} mark={writing} /> : null}
    </ViewportPortal>
  )
}
