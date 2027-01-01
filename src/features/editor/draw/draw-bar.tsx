import { CornerDownRight, type LucideIcon, MoveUpRight, Spline } from 'lucide-react'
import { IconButton } from '@/components/icon-button'
import type { Mark } from '@/ipc'
import { SHORTCUTS, withKeys } from '@/lib/shortcuts'
import { markPaint } from '@/scene/mark-shape'
import { themes } from '@/scene/theme'
import { type Command, useCommands } from '@/stores/command-store'
import { useDrawingStore } from '@/stores/drawing-store'
import { put, withLine } from './edit'
import { useDrawKeys } from './hooks/use-draw-keys'
import { type ArrowLine, takeTool, useToolStore } from './tool-store'
import { TOOLS } from './tools'

const LINES: { line: ArrowLine; label: string; icon: LucideIcon }[] = [
  { line: 'straight', label: 'Straight', icon: MoveUpRight },
  { line: 'elbow', label: 'Elbow', icon: CornerDownRight },
  { line: 'curved', label: 'Curved', icon: Spline },
]
const COLORS: { color: Mark['color']; label: string }[] = [
  { color: 'slate', label: 'White' },
  { color: 'blue', label: 'Blue' },
  { color: 'green', label: 'Green' },
  { color: 'amber', label: 'Amber' },
  { color: 'red', label: 'Red' },
]
const COMMANDS = TOOLS.map(
  ({ tool, icon }): Command => ({
    id: `tool-${tool}`,
    label: `Tool: ${SHORTCUTS[tool].label}`,
    group: 'Actions',
    icon,
    shortcut: tool,
    run: () => takeTool(tool),
  }),
)
const NONE: Command[] = []
const ACTIVE = 'aria-pressed:bg-accent aria-pressed:text-foreground'

/** The tools to draw and write on the canvas. The line and the colour are those of what is selected, or of the next mark. */
export function DrawBar() {
  useDrawKeys()
  const { status, marks, change } = useDrawingStore()
  useCommands(status === 'ready' ? COMMANDS : NONE)
  const { tool, line, color, selectedId } = useToolStore()
  const selected = marks.find(({ id }) => id === selectedId)
  const isDrawing = (tool !== 'select' && tool !== 'hand') || selected !== undefined
  const selectedArrow = selected?.shape.type === 'arrow' ? selected.shape : null
  const isLine = tool === 'line' || selectedArrow?.head === false

  return (
    <>
      <fieldset aria-label="Drawing tools" className="flex gap-0.5">
        {TOOLS.map(({ tool: other, icon }) => (
          <IconButton
            key={other}
            icon={icon}
            label={withKeys(SHORTCUTS[other].label, other)}
            isActive={tool === other}
            disabled={status !== 'ready'}
            onClick={() => takeTool(other)}
            className={ACTIVE}
          />
        ))}
      </fieldset>
      {tool === 'arrow' || tool === 'line' || selectedArrow ? (
        <fieldset aria-label={isLine ? 'Line' : 'Arrow'} className="flex gap-0.5 border-s ps-1.5">
          {LINES.map(({ line: other, label, icon }) => (
            <IconButton
              key={other}
              icon={icon}
              label={`${label} ${isLine ? 'line' : 'arrow'}`}
              isActive={(selectedArrow?.line ?? line) === other}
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
