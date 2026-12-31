import { cn } from 'cn'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { ProjectSummary } from '@/ipc'
import { openDrawing } from '@/stores/drawing-store'
import { useProjectStore } from '@/stores/project-store'
import { Canvas } from '../canvas/canvas'
import { usePicture } from '../canvas/hooks/use-picture'
import { useFolder } from '../link/use-folder'
import { Separator } from './separator'

/** Read the first time a document is shown: its editor is large. */
const DocumentPage = lazy(async () => {
  const { DocumentPage } = await import('@/features/document')
  return { default: DocumentPage }
})

interface ViewsProps {
  project: ProjectSummary
  isPanelOpen: boolean
  /** Back to the projects, when the diagram cannot be read. */
  onLeave: () => void
}

/** The document of a project, its diagram, or both side by side. */
export function Views({ project, isPanelOpen, onLeave }: ViewsProps) {
  const { id, diagram_id, folder, view, document_width } = project
  const saveView = useProjectStore((state) => state.saveView)
  // followed in every view: the document shows the diagram, and a linked folder receives its picture
  const { state, retry } = usePicture(diagram_id)
  useEffect(() => openDrawing(diagram_id), [diagram_id])
  const picture = state.kind === 'shown' ? state.picture : null
  useFolder(id, folder, picture)
  /** The width while the mouse moves the separator. */
  const [moving, setMoving] = useState<number | null>(null)
  const width = moving ?? document_width
  const row = useRef<HTMLDivElement>(null)
  const shown = useRef(view)
  useEffect(() => {
    if (shown.current === view) return
    shown.current = view
    // what had the focus left with its view
    if (document.activeElement === document.body) row.current?.focus()
  }, [view])

  return (
    <div ref={row} tabIndex={-1} className="flex min-h-0 flex-1 outline-hidden">
      {view === 'canvas' ? null : (
        <div
          style={view === 'both' ? { width: `${width}%` } : undefined}
          className={cn(
            'fade-in animate-in duration-250 ease-out',
            view === 'both' ? 'shrink-0' : 'min-w-0 flex-1',
          )}
        >
          <Suspense fallback={null}>
            <DocumentPage projectId={id} live={picture} />
          </Suspense>
        </div>
      )}
      {view === 'both' ? (
        <Separator
          width={width}
          onMove={setMoving}
          onPlace={(place) => {
            setMoving(null)
            if (place !== document_width) void saveView(id, view, place)
          }}
        />
      ) : null}
      {view === 'document' ? null : (
        <Canvas
          projectId={id}
          state={state}
          retry={retry}
          isPanelOpen={isPanelOpen}
          onLeave={onLeave}
        />
      )}
    </div>
  )
}
