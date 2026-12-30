import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { commands } from '@/ipc'
import { useQuitStore } from '@/stores/quit-store'

/** Asks before the app stops, only when a text would be lost. */
export function QuitQuestion() {
  const isAsking = useQuitStore((state) => state.isAsking)
  const close = () => useQuitStore.setState({ isAsking: false })

  return (
    <Dialog open={isAsking} onOpenChange={(isOpen) => (isOpen ? null : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quit without saving?</DialogTitle>
          <DialogDescription>
            The last text of a document could not be saved. It is lost if you quit now.
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={() => void commands.quit()}>
            Quit without saving
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
