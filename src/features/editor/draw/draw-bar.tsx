import {
  CornerDownRight,
  type LucideIcon,
  MousePointer2,
  MoveUpRight,
  Pencil,
  Spline,
  Type,
} from 'lucide-react'
import { IconButton } from '@/components/icon-button'
import type { Mark } from '@/ipc'
import { markPaint } from '@/scene/mark-shape'
import { themes } from '@/scene/theme'
import { useDrawingStore } from '@/stores/drawing-store'
import { put, withLine } from './edit'
import { useDrawKeys } from './hooks/use-draw-keys'
import { type ArrowLine, type Tool, takeTool, useToolStore } from './tool-store'

const TOOLS: { tool: Tool; label: string; icon: LucideIcon }[] = [
  { tool: 'select', label: 'Select (V)', icon: MousePointer2 },
  { tool: 'pencil', label: 'Draw (P)', icon: Pencil },
  { tool: 'arrow', label: 'Arrow (R)', icon: MoveUpRight },
  { tool: 'text', label: 'Text (T)', icon: Type },
]
const LINES: { line: ArrowLine; label: string; icon: LucideIcon }[] = [
  { line: 'straight', label: 'Straight arrow', icon: MoveUpRight },
  { line: 'elbow', label: 'Elbow arrow', icon: CornerDownRight },
  { line: 'curved', label: 'Curved arrow', icon: Spline },
]
const COLORS: { color: Mark['color']; label: string }[] = [
  { color: 'slate', label: 'White' },
  { color: 'blue', label: 'Blue' },
  { color: 'green', label: 'Green' },
  { color: 'amber', label: 'Amber' },
  { color: 'red', label: 'Red' },
]
const ACTIVE = 'aria-pressed:bg-accent aria-pressed:text-foreground'

interface DrawBarProps {
  /** Takes back the last change of the diagram, when it came after the last drawing. Answers whether it did. */
  undoChange: () => boolean
}

/** The tools to draw and write on the canvas. The line and the colour are those of what is selected, or of the next mark. */
export function DrawBar({ undoChange }: DrawBarProps) {
  useDrawKeys(undoChange)
  const { status, marks, change } = useDrawingStore()
  const { tool, line, color, selectedId } = useToolStore()
  const selected = marks.find(({ id }) => id === selectedId)
  const isDrawing = tool !== 'select' || selected !== undefined
  const selectedLine = selected?.shape.type === 'arrow' ? selected.shape.line : null

  return (
    <>
      <fieldset aria-label="Drawing tools" className="flex gap-0.5">
        {TOOLS.map(({ tool: other, label, icon }) => (
          <IconButton
            key={other}
            icon={icon}
            label={label}
            isActive={tool === other}
            disabled={status !== 'ready'}
            onClick={() => takeTool(other)}
            className={ACTIVE}
          />
        ))}
      </fieldset>
      {tool === 'arrow' || selectedLine ? (
        <fieldset aria-label="Arrow" className="flex gap-0.5 border-s ps-1.5">
          {LINES.map(({ line: other, label, icon }) => (
            <IconButton
              key={other}
              icon={icon}
              label={label}
              isActive={(selectedLine ?? line) === other}
              onClick={() => {
                useToolStore.setState({ line: other })
                if (selected) change(put(marks, withLine(selected, other)))
              }}
              className={ACTIVE}
            />
          ))}
        </fieldset>
      ) : null}
      {isDrawing ? (
        <fieldset aria-label="Colour" className="flex items-center gap-0.5 border-s ps-1.5">
          {COLORS.map(({ color: other, label }) => (
            <button
              key={other}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={(selected?.color ?? color) === other}
              onClick={() => {
                useToolStore.setState({ color: other })
                if (selected) change(put(marks, { ...selected, color: other }))
              }}
              className="flex size-7 items-center justify-center rounded-md outline-hidden focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-accent"
            >
              <svg aria-hidden className="size-3.5">
                <circle cx="7" cy="7" r="6" fill={markPaint(other, themes.dark).color} />
              </svg>
            </button>
          ))}
        </fieldset>
      ) : null}
    </>
  )
}
