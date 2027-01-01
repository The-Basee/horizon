import { useRef, useState } from 'react'
import { commands, errorMessage, type KitIcon, type ProjectSummary } from '@/ipc'
import { categoryName } from '@/lib/category-name'
import { formOfPack } from '@/lib/form-of-pack'

/** What the last addition did, for the icon it was about. */
export type Added = { key: string; text: string; hasFailed: boolean }

/** Adds an icon as a component to the diagram of the project, which is not on the screen. */
export function useAdd(project: ProjectSummary | null, onAdded: () => void) {
  const [added, setAdded] = useState<Added | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  // at once, where the state waits for the next drawing: a double click adds one component
  const isBusy = useRef(false)

  const add = async ({ key, name, category, pack }: KitIcon) => {
    if (!project || isBusy.current) return
    isBusy.current = true
    setIsAdding(true)
    setAdded(null)
    const subtitle = category ? categoryName(category) : null
    try {
      await commands.applyBatch(
        project.diagram_id,
        [{ op: 'add_component', name, subtitle, icon: key, form: formOfPack(pack) }],
        null,
      )
      setAdded({ key, text: `${name} is in ${project.name}.`, hasFailed: false })
      onAdded()
    } catch (error) {
      setAdded({ key, text: errorMessage(error), hasFailed: true })
    } finally {
      isBusy.current = false
      setIsAdding(false)
    }
  }
  return { add, added, isAdding }
}
