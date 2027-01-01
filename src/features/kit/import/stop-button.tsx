import { Button } from '@/components/ui/button'
import { commands } from '@/ipc'

/** Stops the import of a ZIP: nothing of it is saved. */
export function StopButton() {
  return (
    <Button
      variant="secondary"
      className="shrink-0 self-end"
      onClick={() => void commands.stopImport()}
    >
      Cancel
    </Button>
  )
}
