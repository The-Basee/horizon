import {
  ClipboardPaste,
  Copy,
  CopyPlus,
  type LucideIcon,
  Redo2,
  Scissors,
  SquareDashed,
  Trash2,
  Undo2,
} from 'lucide-react'
import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { ItemId } from '@/ipc'
import { asksFor, SHORTCUTS } from '@/lib/shortcuts'
import { type Command, useCommands } from '@/stores/command-store'
import { useDiagramStore } from '@/stores/diagram-store'
import { useDrawingStore } from '@/stores/drawing-store'
import type { Picture } from '../../canvas/to-flow'
import { selectMarks, useToolStore } from '../../draw/tool-store'
import { useHistory } from '../../history/use-history'
import type { Send } from '../../panel/hooks/use-save'
import { useCopiedStore } from '../copied-store'
import { nearest } from '../nearest'
import { cutOperations, deleteOperations } from '../remove'
import { selectedMarks, useClipboard } from './use-clipboard'

/** From here, a message says what was deleted, with Undo. */
const MANY = 10

const ACTIONS = {
  undo: Undo2,
  redo: Redo2,
  copy: Copy,
  cut: Scissors,
  paste: ClipboardPaste,
  duplicate: CopyPlus,
  delete: Trash2,
  selectAll: SquareDashed,
} satisfies Partial<Record<keyof typeof SHORTCUTS, LucideIcon>>
type Action = keyof typeof ACTIONS
const IDS = Object.keys(ACTIONS) as Action[]
const ON_SELECTION: Action[] = ['copy', 'cut', 'duplicate', 'delete']

interface EditingOptions {
  projectId: ItemId
  /** What is on the canvas. */
  picture: Picture | null
  pane: RefObject<HTMLElement | null>
  selection: ItemId[]
  onSelect: (selection: ItemId[]) => void
  onPasted: (ids: ItemId[]) => void
  /** A pasted text, to propose in the quick entry. */
  onText: (text: string) => void
  send: Send
  savedAt: RefObject<number>
  say: (text: string, revision?: number) => void
  refuse: (reason: string) => void
}

/** What every editor has: undo, copy, delete and select, with the keys and from "Search or run". */
export function useEditing(options: EditingOptions) {
  const { projectId, picture, pane, selection, onSelect, onPasted, onText } = options
  const { send, savedAt, say, refuse } = options
  const { undo, undoBatches, redo } = useHistory({ say, refuse })
  const { copy, duplicate, paste } = useClipboard({
    projectId,
    selection,
    send,
    refuse,
    onPasted,
    onText,
  })

  const remove = async (isCut: boolean) => {
    const { diagram } = useDiagramStore.getState()
    const operations = (isCut ? cutOperations : deleteOperations)(diagram ?? {}, selection)
    const marks = selectedMarks()
    if (operations.length > 0 && !(await send(operations))) return
    if (marks.length > 0) {
      const drawing = useDrawingStore.getState()
      drawing.change(drawing.marks.filter((mark) => !marks.some(({ id }) => id === mark.id)))
    }
    onSelect([])
    selectMarks([])
    const count = operations.length + marks.length
    if (count >= MANY) say(`Deleted ${count} items`, savedAt.current)
  }
  const actions: Record<Action, () => void> = {
    undo: () => void undo(),
    redo: () => void redo(),
    copy,
    cut: () => void (copy() && remove(true)),
    paste,
    duplicate,
    delete: () => void remove(false),
    selectAll: () => {
      const { diagram } = picture ?? {}
      onSelect([...(diagram?.groups ?? []), ...(diagram?.components ?? [])].map(({ id }) => id))
      selectMarks(useDrawingStore.getState().marks.map(({ id }) => id))
    },
  }
  const selectNearest = (key: string) => {
    const id = picture && nearest(picture, selection.at(-1), key)
    if (!id) return
    onSelect([id])
    selectMarks([])
    // React Flow brings what has the focus into view, and a screen reader says its name
    pane.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`)?.focus()
  }
  const hasMarks = useToolStore((state) => state.selectedId !== null || state.markIds.length > 0)
  const hasSelection = selection.length > 0 || hasMarks

  // the listener and the commands stay, and do what the last drawing knows
  const latest = useRef({ actions, hasSelection, selectNearest })
  useEffect(() => {
    latest.current = { actions, hasSelection, selectNearest }
  })
  useLayoutEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { actions, hasSelection, selectNearest } = latest.current
      if (asksFor(event, 'nearest')) {
        event.preventDefault()
        return selectNearest(event.key)
      }
      const id = IDS.find((id) => asksFor(event, id))
      // the browser says what is in the clipboard with its own event
      if (!id || id === 'paste') return
      if (ON_SELECTION.includes(id)) {
        // a text of the page that is selected is what the person copies
        const isText = getSelection()?.isCollapsed === false
        if (!hasSelection || event.repeat || (id === 'copy' && isText)) return
      }
      event.preventDefault()
      actions[id]()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const hasCopied = useCopiedStore((state) => state.copied !== null)
  useCommands(
    useMemo<Command[]>(
      () =>
        IDS.filter((id) =>
          id === 'paste' ? hasCopied : hasSelection || !ON_SELECTION.includes(id),
        ).map((id) => ({
          id: `edit-${id}`,
          label: SHORTCUTS[id].label,
          group: 'Actions',
          icon: ACTIONS[id],
          shortcut: id,
          run: () => latest.current.actions[id](),
        })),
      [hasSelection, hasCopied],
    ),
  )
  return { undo, undoBatches }
}
