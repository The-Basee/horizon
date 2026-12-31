import type { EditorView } from '@codemirror/view'
import {
  Bold,
  Code,
  Heading,
  Italic,
  Link,
  List,
  ListChecks,
  type LucideIcon,
  Quote,
  Table,
  Workflow,
} from 'lucide-react'
import { Toolbar as Bar } from 'radix-ui'
import { IconButton } from '@/components/icon-button'
import { shortcut } from '@/lib/platform'
import { apply } from './apply'
import { insertDiagram, table } from './blocks'
import type { Action } from './edit'
import { bold, code, italic, link } from './inline'
import { checklist, heading, list, quote } from './lines'
import { TableMenu } from './table-menu'

const BUTTONS: { label: string; key?: string; icon: LucideIcon; action: Action }[] = [
  { label: 'Heading', icon: Heading, action: heading },
  { label: 'Bold', key: 'B', icon: Bold, action: bold },
  { label: 'Italic', key: 'I', icon: Italic, action: italic },
  { label: 'List', icon: List, action: list },
  { label: 'Checklist', icon: ListChecks, action: checklist },
  { label: 'Table', icon: Table, action: table },
  { label: 'Link', icon: Link, action: link },
  { label: 'Quote', icon: Quote, action: quote },
  { label: 'Code', icon: Code, action: code },
  { label: 'Insert diagram', icon: Workflow, action: insertDiagram },
]

interface ToolbarProps {
  projectId: string
  /** `null` until the editor is there. */
  view: EditorView | null
  /** Tells the person what happened. */
  onSay: (text: string) => void
}

/** Writes the signs of Markdown for the person. One stop of the Tab key, then the arrows. */
export function Toolbar({ projectId, view, onSay }: ToolbarProps) {
  return (
    <Bar.Root
      aria-label="Format"
      className="mx-auto flex w-full max-w-3xl flex-wrap items-center px-5.5"
    >
      {BUTTONS.map(({ label, key, icon, action }) => (
        <Bar.Button key={label} asChild>
          <IconButton
            icon={icon}
            label={key ? `${label} (${shortcut(key)})` : label}
            size="icon-sm"
            disabled={!view}
            onClick={() => {
              if (view) apply(view, action)
            }}
          />
        </Bar.Button>
      ))}
      <TableMenu projectId={projectId} view={view} onSay={onSay} />
    </Bar.Root>
  )
}
