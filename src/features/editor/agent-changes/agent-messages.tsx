import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Diagram } from '@/ipc'
import { Notice } from '../canvas/notice'
import { hasItem } from '../has-item'
import { deletedIn, textOf, type Work } from './changes'
import { forgetWork, hideWork, showWork, useChangesStore } from './stores/changes-store'

const SHOWN_MS = 8000

interface AgentMessagesProps {
  diagram: Diagram
  /** Takes back this many batches of an agent. The button has left. */
  onUndo: (actor: string, batches: number) => void
}

/** What each agent just did, with Show and Undo. */
export function AgentMessages({ diagram, onUndo }: AgentMessagesProps) {
  const works = useChangesStore((state) => state.works)
  const announced = useChangesStore((state) => state.announced)
  return (
    <>
      <p role="status" className="sr-only">
        {announced}
      </p>
      {works
        .filter((work) => work.isShown)
        .map((work) => (
          <AgentMessage
            key={work.key}
            work={work}
            diagram={diagram}
            onUndo={() => {
              forgetWork(work.key)
              onUndo(work.actor, work.batches)
            }}
          />
        ))}
    </>
  )
}

interface AgentMessageProps {
  work: Work
  diagram: Diagram
  onUndo: () => void
}

function AgentMessage({ work, diagram, onUndo }: AgentMessageProps) {
  const { key, batches, ids, canUndo } = work
  const isAway = useChangesStore((state) => state.isAway)
  const [isHeld, setIsHeld] = useState(false)
  // each batch starts the time again
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (isHeld || isAway) return
    const timer = setTimeout(() => hideWork(key), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [key, batches, isHeld, isAway])

  const deleted = deletedIn(work, diagram)
  const hold = () => setIsHeld(true)
  const letGo = () => setIsHeld(false)
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only waits while the person reads it or is on a button
    <div
      className="pointer-events-auto max-w-full"
      onPointerEnter={hold}
      onPointerLeave={letGo}
      onFocus={hold}
      onBlur={letGo}
    >
      <Notice>
        <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-sky" />
        <span className="min-w-0">
          {textOf(work)}
          {deleted ? <span className="block text-muted-foreground">{deleted}</span> : null}
        </span>
        {ids.some((id) => hasItem(diagram, id)) ? (
          <Button variant="secondary" onClick={() => showWork(work)}>
            Show
          </Button>
        ) : null}
        {canUndo ? (
          <Button variant="secondary" onClick={onUndo}>
            Undo
          </Button>
        ) : null}
      </Notice>
    </div>
  )
}
