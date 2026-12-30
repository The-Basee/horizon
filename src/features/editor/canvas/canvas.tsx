import { Plus } from 'lucide-react'
import { useRef } from 'react'

import { CanvasGrid } from '@/components/canvas-grid'
import { Button } from '@/components/ui/button'
import { FlowCanvas } from './flow-canvas'
import { usePicture } from './hooks/use-picture'
import { Middle } from './middle'

interface CanvasProps {
  diagramId: string
  /** Back to the projects, when the diagram cannot be read. */
  onLeave: () => void
}

/** The diagram of a project, always the one that is saved. */
export function Canvas({ diagramId, onLeave }: CanvasProps) {
  const pane = useRef<HTMLDivElement>(null)
  const { state, retry } = usePicture(diagramId)

  return (
    <div ref={pane} aria-busy={state.kind === 'loading'} className="relative min-h-0 flex-1">
      {state.kind === 'loading' ? (
        <Middle>
          {/* most diagrams are there before it is seen */}
          <p className="animate-in fade-in fill-mode-both text-muted-foreground delay-150">
            Opening the diagram…
          </p>
        </Middle>
      ) : state.kind === 'unreadable' ? (
        <Middle>
          <h2 className="font-semibold text-base">This diagram cannot be shown</h2>
          <p role="alert" className="text-muted-foreground">
            {state.message}
          </p>
          <div className="mt-2 flex gap-2">
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
            <Button variant="ghost" onClick={onLeave}>
              Back to projects
            </Button>
          </div>
        </Middle>
      ) : state.kind === 'empty' ? (
        <Middle>
          <h2 className="font-semibold text-base">Start with a component</h2>
          <p className="text-muted-foreground">Press A and type a name, for example PostgreSQL</p>
          <Button className="mt-2" disabled title="Not available yet">
            <Plus />
            Add
          </Button>
        </Middle>
      ) : state.picture ? (
        <FlowCanvas picture={state.picture} pane={pane} />
      ) : (
        <CanvasGrid />
      )}
      {/* always there, so that a screen reader says the text when it arrives */}
      <div
        role="status"
        className="pointer-events-none absolute inset-x-0 bottom-4.5 z-10 flex justify-center px-4"
      >
        {state.kind === 'shown' && state.hasFailed ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border bg-popover py-1.5 ps-4 pe-1.5 shadow-lg">
            <span>The layout could not be updated. Your changes are saved.</span>
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
