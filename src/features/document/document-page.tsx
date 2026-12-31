import { EditorView } from '@codemirror/view'
import { FileText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { ItemId } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { useFollowDiagram } from './hooks/use-follow-diagram'
import { linksOf } from './links'
import { OtherText } from './other/other-text'
import type { LivePicture } from './preview/picture'
import { Preview } from './preview/preview'
import { openDocument, useDocumentStore } from './stores/document-store'
import { MarkdownEditor } from './text/markdown-editor'
import { Toolbar } from './toolbar/toolbar'

const MODES = ['Edit', 'Preview'] as const
type Mode = (typeof MODES)[number]

interface DocumentPageProps {
  projectId: string
  /** The diagram as it is now, for the place where the document shows it. */
  live: LivePicture | null
  /** Shows a component on the canvas. */
  onShow: (id: ItemId) => void
  /** The component whose first link is looked for. */
  wanted: ItemId | null
  /** It was found, or there is none. */
  onWanted: () => void
}

/** `arch.md`: read as GitHub shows it, or edited with its signs. */
export function DocumentPage({ projectId, live, onShow, wanted, onWanted }: DocumentPageProps) {
  const { status, message, text, failure, retry, create, edit, save } = useDocumentStore()
  const page = useRef<HTMLElement>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [mode, setMode] = useState<Mode>('Preview')
  /** The editor stays after its first use, and keeps its history and its place. */
  const [isUsed, setIsUsed] = useState(false)
  const [view, setView] = useState<EditorView | null>(null)
  const isEditing = mode === 'Edit'

  useEffect(() => openDocument(projectId), [projectId])
  const tableFailure = useFollowDiagram(projectId)
  const [said, setSaid] = useState<string | null>(null)
  useEffect(() => {
    // just opened, the store is already another one than what was drawn
    if (!wanted || status === 'loading' || useDocumentStore.getState().status === 'loading') return
    onWanted()
    const doc = isEditing && view ? view.state.doc.toString() : (text ?? '')
    const link = linksOf(doc).find(({ id }) => id === wanted)
    if (!link) {
      const { diagram } = useDiagramStore.getState()
      const name = diagram?.components?.find(({ id }) => id === wanted)?.name
      return setSaid(`arch.md has no link to ${name ?? 'it'} yet. Type @ in the text to add one.`)
    }
    setSaid(null)
    if (isEditing && view) {
      view.dispatch({
        selection: { anchor: link.from, head: link.to },
        effects: EditorView.scrollIntoView(link.from, { y: 'center' }),
      })
      return view.focus()
    }
    const links = page.current?.querySelectorAll<HTMLElement>('[data-component]') ?? []
    const shown = [...links].find(({ dataset }) => dataset.component === wanted)
    shown?.scrollIntoView({ block: 'center' })
    shown?.focus({ preventScroll: true })
  }, [wanted, onWanted, status, text, isEditing, view])
  useEffect(() => {
    if (isEditing) view?.focus()
  }, [isEditing, view])

  const show = (next: Mode) => {
    setMode(next)
    if (next === 'Edit') setIsUsed(true)
    else void save()
  }

  return (
    <section
      ref={page}
      aria-label="Document"
      tabIndex={-1}
      className="flex h-full min-h-0 flex-col outline-hidden"
    >
      <header className="mx-auto flex w-full max-w-3xl shrink-0 items-center gap-1.5 px-7 pt-5 pb-2.5 text-tertiary-foreground">
        <FileText aria-hidden className="size-3.25" />
        <span className="font-mono text-xs">arch.md</span>
        {text === null ? null : (
          <ToggleGroup
            type="single"
            aria-label="Mode"
            value={mode}
            onValueChange={(value) => {
              // empty when the selected mode is pressed again
              const next = MODES.find((name) => name === value)
              if (next) show(next)
            }}
            className="ms-auto gap-0.5 bg-muted p-0.5"
          >
            {MODES.map((name) => (
              <ToggleGroupItem
                key={name}
                value={name}
                size="sm"
                className="h-6 rounded-md px-2 text-muted-foreground text-xs data-[state=on]:bg-accent data-[state=on]:text-foreground"
              >
                {name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </header>
      {isEditing && text !== null ? (
        <Toolbar projectId={projectId} view={view} onSay={setSaid} />
      ) : null}
      <OtherText onAnswered={() => (isEditing ? view : page.current)?.focus()} />
      <p role="status" className="shrink-0 px-7 wrap-anywhere empty:hidden">
        {failure ? `Not saved: ${failure}` : (tableFailure ?? said)}
      </p>
      {status === 'error' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 p-7 text-center">
          <h2 className="font-semibold text-base">This document cannot be shown</h2>
          <p role="alert" className="text-muted-foreground">
            {message}
          </p>
          <Button variant="secondary" className="mt-2" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : status === 'loading' ? null : text === null ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 p-7 text-center">
          <h2 className="font-semibold text-base">No document yet</h2>
          <p className="max-w-72 text-muted-foreground">
            Explain the diagram beside it: what the system does, its main flows and its decisions.
          </p>
          <Button
            className="mt-2"
            disabled={isCreating}
            onClick={async () => {
              setIsCreating(true)
              await create()
              setIsCreating(false)
              if (useDocumentStore.getState().text !== null) show('Edit')
            }}
          >
            Create arch.md
          </Button>
        </div>
      ) : (
        <>
          {isUsed ? (
            <div hidden={!isEditing} className="min-h-0 flex-1">
              <MarkdownEditor
                text={text}
                onChange={edit}
                onLeave={save}
                onReady={setView}
                onShow={onShow}
              />
            </div>
          ) : null}
          {isEditing ? null : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Preview
                text={text}
                live={live}
                onShow={onShow}
                className="mx-auto max-w-3xl px-7 pt-1.5 pb-7"
              />
            </div>
          )}
        </>
      )}
    </section>
  )
}
