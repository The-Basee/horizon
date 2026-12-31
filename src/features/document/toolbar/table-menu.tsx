import type { EditorView } from '@codemirror/view'
import { Boxes } from 'lucide-react'
import { Toolbar as Bar } from 'radix-ui'
import { IconButton } from '@/components/icon-button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { commands, errorMessage } from '@/ipc'
import { useProjectStore } from '@/stores/project-store'
import { difference } from '../text/line-ends'
import { apply } from './apply'
import { insert } from './blocks'

const REPLACED = 'Horizon writes this table: what you type in it is replaced when it is refreshed.'

interface TableMenuProps {
  projectId: string
  view: EditorView | null
  /** Tells the person what happened. */
  onSay: (text: string) => void
}

/** The table of the components: made when the person asks, or at each change of the diagram. */
export function TableMenu({ projectId, view, onSay }: TableMenuProps) {
  const { projects, setTableRefresh } = useProjectStore()
  const isAutomatic = projects.find(({ id }) => id === projectId)?.refreshes_table ?? false

  const make = async (view: EditorView): Promise<void> => {
    const text = view.state.doc.toString()
    try {
      const { block, markdown } = await commands.componentsTable(projectId, text)
      // something was typed since
      if (view.state.doc.toString() !== text) return make(view)
      if (!markdown) {
        apply(view, insert(block, 'Name'))
        return onSay(REPLACED)
      }
      if (markdown === text) return onSay('The table is the same as the diagram.')
      view.dispatch({ changes: difference(text, markdown), userEvent: 'input' })
      onSay('The table was made again. Undo brings back what was typed in it.')
    } catch (error) {
      onSay(errorMessage(error))
    }
  }

  return (
    <DropdownMenu>
      <Bar.Button asChild>
        <DropdownMenuTrigger asChild>
          <IconButton icon={Boxes} label="Components table" size="icon-sm" disabled={!view} />
        </DropdownMenuTrigger>
      </Bar.Button>
      <DropdownMenuContent
        className="w-72"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          view?.focus()
        }}
      >
        <DropdownMenuItem onSelect={() => view && void make(view)}>
          Insert or refresh the table
        </DropdownMenuItem>
        <DropdownMenuCheckboxItem
          checked={isAutomatic}
          onCheckedChange={(isOn) => {
            void setTableRefresh(projectId, isOn)
            if (isOn) onSay(REPLACED)
          }}
        >
          Refresh when the diagram changes
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
