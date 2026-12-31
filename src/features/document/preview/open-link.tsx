import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { commands, errorMessage } from '@/ipc'

interface OpenLinkProps {
  address: string
  onClose: () => void
  /** The link takes the focus again. */
  onClosed: () => void
}

/** Shows where a link goes before it leaves the app: its text can say something else. */
export function OpenLink({ address, onClose, onClosed }: OpenLinkProps) {
  const [failure, setFailure] = useState<string | null>(null)
  const open = async () => {
    try {
      await commands.openLink(address)
      onClose()
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }

  return (
    <Dialog open onOpenChange={(isOpen) => (isOpen ? null : onClose())}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onClosed()
        }}
      >
        <DialogHeader>
          <DialogTitle>Open this link?</DialogTitle>
          <DialogDescription className="max-h-40 overflow-y-auto font-mono wrap-anywhere">
            {address}
          </DialogDescription>
        </DialogHeader>
        {failure ? <p role="alert">Not opened: {failure}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={open}>Open</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
