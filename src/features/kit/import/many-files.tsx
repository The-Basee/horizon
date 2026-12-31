import { Button } from '@/components/ui/button'
import { closeImport } from './import-store'

interface ManyFilesProps {
  count: number
  onAdd: () => void
}

/** Asks before a large folder fills the project. */
export function ManyFiles({ count, onAdd }: ManyFilesProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-input p-6">
      <p role="alert">There are {count} images. Add them all to this project?</p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={closeImport}>
          Cancel
        </Button>
        <Button onClick={onAdd}>Add {count} images</Button>
      </div>
    </div>
  )
}
