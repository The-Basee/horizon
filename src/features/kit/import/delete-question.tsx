import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { commands, errorMessage, type ProjectImage } from '@/ipc'

interface DeleteQuestionProps {
  image: ProjectImage
  onCancel: () => void
  onDeleted: () => Promise<void>
}

/** Says where an image is used before it goes: it does not come back. */
export function DeleteQuestion({ image, onCancel, onDeleted }: DeleteQuestionProps) {
  const [isWorking, setIsWorking] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const { key, name, used_by } = image
  const count = used_by.length

  const remove = async () => {
    setIsWorking(true)
    try {
      await commands.deleteImage(key)
      await onDeleted()
    } catch (error) {
      setFailure(errorMessage(error))
      setIsWorking(false)
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
      <div className="min-w-0 flex-1">
        <p>
          {count === 0
            ? `Delete ${name}? It is not used.`
            : count === 1
              ? 'Used by 1 item. It will get a generic icon.'
              : `Used by ${count} items. They will get a generic icon.`}
        </p>
        <p title={used_by.join(', ')} className="truncate text-muted-foreground text-xs">
          {used_by.join(', ')}
        </p>
        {failure ? (
          <p role="alert" className="text-destructive">
            {failure}
          </p>
        ) : null}
      </div>
      <Button variant="secondary" autoFocus onClick={onCancel}>
        Cancel
      </Button>
      <Button variant="destructive" disabled={isWorking} onClick={remove}>
        Delete
      </Button>
    </div>
  )
}
