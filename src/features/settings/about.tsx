import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { commands } from '@/ipc'

/** The version, and what others wrote. Their text is big, so it is read when the window opens. */
export function About({ onClose }: { onClose: () => void }) {
  const [version, setVersion] = useState('')
  const [notices, setNotices] = useState('Reading the licences…')

  useEffect(() => {
    void commands.appInfo().then((info) => setVersion(info.version))
    void import('../../../THIRD-PARTY.md?raw').then((file) => setNotices(file.default))
  }, [])

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl">
        <DialogTitle>Horizon {version}</DialogTitle>
        <DialogDescription>
          Free, with the MIT licence. Names and logos of other companies belong to their owners:
          there is no partnership with them.
        </DialogDescription>
        <pre
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a long text is read to its end with the arrow keys
          tabIndex={0}
          className="wrap-anywhere max-h-[60vh] select-text overflow-y-auto whitespace-pre-wrap rounded-lg bg-background p-3 font-mono text-xs"
        >
          {notices}
        </pre>
      </DialogContent>
    </Dialog>
  )
}
