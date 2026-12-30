import { useState } from 'react'
import { commands, type Diagram, errorMessage, type ProjectSummary } from '@/ipc'
import { sendDiagram } from '../lib/send-diagram'

interface UseSendOptions {
  onClose: () => void
  onCreated: (projectId: string) => void
}

/** Saves the diagram. The dialog stays open when it is refused, with the reason. */
export function useSend({ onClose, onCreated }: UseSendOptions) {
  const [isSending, setIsSending] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const send = async (work: () => Promise<void>) => {
    setIsSending(true)
    setFailure(null)
    try {
      await work()
      onClose()
    } catch (error) {
      setFailure(errorMessage(error))
      setIsSending(false)
    }
  }

  return {
    isSending,
    failure,
    addTo: ({ diagram_id }: ProjectSummary, diagram: Diagram) =>
      send(() => sendDiagram(diagram_id, diagram)),
    create: (name: string, diagram: Diagram) =>
      send(async () => {
        const { id, diagram_id } = await commands.createProject(name, null)
        try {
          await sendDiagram(diagram_id, diagram)
          const { title = name, direction = 'LR' } = diagram
          await commands.applyBatch(diagram_id, [{ op: 'set_diagram', title, direction }], null)
        } catch (error) {
          // nothing is left of a project that could not be filled
          await commands.deleteProject(id)
          await commands.deleteProjectForever(id)
          throw error
        }
        onCreated(id)
      }),
  }
}
