import { useEffect, useRef, useState } from 'react'
import { commands, type Diagram, errorMessage } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { useProjectStore } from '@/stores/project-store'
import { withNewNames } from '../links'
import { useDocumentStore } from '../stores/document-store'

/** After the last key, in milliseconds. */
const QUIET_MS = 2000

/**
 * Keeps the document true when the diagram changes: the names in its links, and its table when the person chose it.
 * Answers why the table could not be made.
 */
export function useFollowDiagram(projectId: string): string | null {
  const diagram = useDiagramStore((state) => state.diagram)
  const text = useDocumentStore((state) => state.text)
  const hasConflict = useDocumentStore((state) => state.other !== null)
  const isAutomatic = useProjectStore(
    ({ projects }) => projects.find(({ id }) => id === projectId)?.refreshes_table ?? false,
  )
  const [failure, setFailure] = useState<string | null>(null)

  const named = useRef<Diagram | null>(null)
  const hasText = text !== null
  useEffect(() => {
    if (!diagram || !hasText) return
    const before = named.current
    named.current = diagram
    const { text, edit } = useDocumentStore.getState()
    if (!before || text === null) return
    const next = withNewNames(text, before, diagram)
    if (next !== text) edit(next)
  }, [diagram, hasText])

  /** The diagram that the table was made from. What the person writes in the table stays until the next one. */
  const made = useRef<Diagram | null>(null)
  useEffect(() => {
    if (!isAutomatic) {
      made.current = null
      return setFailure(null)
    }
    if (!diagram || text === null || hasConflict || made.current === diagram) return
    let isOld = false
    // each key starts the time again
    const timer = setTimeout(async () => {
      try {
        const { markdown } = await commands.componentsTable(projectId, text)
        if (isOld) return
        made.current = diagram
        setFailure(null)
        if (markdown && markdown !== text) useDocumentStore.getState().edit(markdown)
      } catch (error) {
        if (!isOld) setFailure(errorMessage(error))
      }
    }, QUIET_MS)
    return () => {
      isOld = true
      clearTimeout(timer)
    }
  }, [projectId, isAutomatic, diagram, text, hasConflict])

  return failure
}
