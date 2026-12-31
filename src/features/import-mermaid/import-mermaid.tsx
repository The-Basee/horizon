import { FileUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import type { Diagram, ProjectSummary } from '@/ipc'
import { useFlowchart } from './hooks/use-flowchart'
import { useSend } from './hooks/use-send'
import { findSources } from './lib/find-flowcharts'
import { Preview } from './preview'
import { SourcePicker } from './source-picker'

const LARGEST_FILE = 1024 * 1024

interface ImportMermaidProps {
  /** What was pasted before the window opened. */
  text?: string
  /** The open project, which can receive the diagram. */
  project: ProjectSummary | null
  onClose: () => void
  onCreated: (projectId: string) => void
}

/** Makes a diagram from a Mermaid flowchart, pasted or read from a file. */
export function ImportMermaid({
  text: pasted = '',
  project,
  onClose,
  onCreated,
}: ImportMermaidProps) {
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(pasted)
  const [fileName, setFileName] = useState<string | null>(null)
  const [fileProblem, setFileProblem] = useState<string | null>(null)
  const [chosen, setChosen] = useState(0)
  const sources = findSources(text)
  const state = useFlowchart(sources[chosen])
  const { isSending, failure, addTo, create } = useSend({ onClose, onCreated })

  const show = (next: string, file: string | null) => {
    setText(next)
    setFileName(file)
    setFileProblem(null)
    setChosen(0)
  }
  const openFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > LARGEST_FILE) return setFileProblem('This file is larger than 1 MB.')
    try {
      show(await file.text(), file.name.replace(/\.[^.]+$/, ''))
    } catch {
      setFileProblem('This file cannot be read.')
    }
  }
  const nameOf = (diagram: Diagram) => diagram.title ?? fileName ?? 'Imported diagram'

  const problem = fileProblem ?? failure ?? (state.kind === 'problem' ? state.message : null)
  const diagram = state.kind === 'ready' ? state.diagram : null

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[calc(100%-2rem)] overflow-auto sm:max-w-4xl">
        <DialogTitle>Import a Mermaid flowchart</DialogTitle>
        <DialogDescription>Paste its text, or open a .mmd or .md file.</DialogDescription>
        <div className="grid gap-4 md:grid-cols-2">
          <Textarea
            aria-label="Mermaid text"
            aria-invalid={state.kind === 'problem'}
            value={text}
            onChange={(event) => show(event.target.value, null)}
            placeholder={
              'flowchart LR\n  web[Web app] -->|HTTPS| api[REST API]\n  api --> db[(PostgreSQL)]'
            }
            spellCheck={false}
            className="field-sizing-fixed h-80 resize-none whitespace-pre font-mono"
          />
          <div className="flex h-80 items-center justify-center overflow-hidden rounded-lg border bg-background p-4">
            {diagram ? (
              <Preview diagram={diagram} />
            ) : (
              <p className="text-muted-foreground">The diagram shows here.</p>
            )}
          </div>
        </div>
        {sources.length > 1 ? (
          <SourcePicker count={sources.length} chosen={chosen} onChoose={setChosen} />
        ) : null}
        <div className="min-h-5">
          {problem ? (
            <p role="alert" className="text-destructive">
              {problem}
            </p>
          ) : (
            <p role="status" className="text-muted-foreground">
              {state.kind === 'ready' ? state.summary : null}
            </p>
          )}
        </div>
        <DialogFooter>
          <input
            ref={input}
            type="file"
            aria-label="Mermaid file"
            accept=".mmd,.mermaid,.md,.markdown,.txt"
            hidden
            onChange={(event) => {
              void openFile(event.target.files?.[0])
              // the same file can be chosen again after a change
              event.target.value = ''
            }}
          />
          <Button variant="ghost" className="sm:me-auto" onClick={() => input.current?.click()}>
            <FileUp />
            Open a file
          </Button>
          {project ? (
            <Button
              variant="secondary"
              disabled={!diagram || isSending}
              onClick={() => diagram && addTo(project, diagram)}
            >
              <span className="max-w-60 truncate">Add to {project.name}</span>
            </Button>
          ) : null}
          <Button
            disabled={!diagram || isSending}
            onClick={() => diagram && create(nameOf(diagram), diagram)}
          >
            Create a project
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
