import { useEffect } from 'react'
import { useFollowDiagram } from './hooks/use-follow-diagram'
import { openDocument } from './stores/document-store'

/** Follows the diagram while only the canvas is shown. */
export function HiddenDocument({ projectId }: { projectId: string }) {
  useEffect(() => openDocument(projectId), [projectId])
  useFollowDiagram(projectId)
  return null
}
