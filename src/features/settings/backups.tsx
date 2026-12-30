import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { type Backup, commands, errorMessage } from '@/ipc'
import { BackupList } from './backup-list'
import { RestoreQuestion } from './restore-question'

interface BackupsProps {
  onClose: () => void
  /** All the data is another one: everything must be read again. */
  onRestored: () => void
}

/** Saves everything in one file, or replaces everything by such a file. */
export function Backups({ onClose, onRestored }: BackupsProps) {
  const [backups, setBackups] = useState<Backup[]>([])
  const [asked, setAsked] = useState<Backup | null>(null)
  const [isWorking, setIsWorking] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const run = async (work: () => Promise<void>) => {
    setIsWorking(true)
    setProblem(null)
    try {
      await work()
    } catch (error) {
      setProblem(errorMessage(error))
    }
    setIsWorking(false)
  }
  const read = useCallback(async () => setBackups(await commands.listBackups()), [])

  useEffect(() => {
    read().catch((error) => setProblem(errorMessage(error)))
  }, [read])

  const backUp = () =>
    run(async () => {
      setSaved((await commands.backUp()).name)
      await read()
    })
  const restore = ({ name }: Backup) => {
    setAsked(null)
    setSaved(null)
    return run(async () => {
      await commands.restoreBackup(name)
      onRestored()
    })
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>Back up and restore</DialogTitle>
        {asked ? (
          <RestoreQuestion
            backup={asked}
            onCancel={() => setAsked(null)}
            onRestore={() => restore(asked)}
          />
        ) : (
          <>
            <DialogDescription>
              One file holds all your projects, documents and icons. To change computer, put it in
              the Downloads folder of the other one, and open this window there.
            </DialogDescription>
            <Button className="justify-self-start" disabled={isWorking} onClick={backUp}>
              Back up now
            </Button>
            {problem ? (
              <p role="alert" className="text-destructive">
                {problem}
              </p>
            ) : null}
            <p role="status" className="break-words text-muted-foreground empty:hidden">
              {saved ? `Saved in your Downloads folder: ${saved}` : null}
            </p>
            <BackupList backups={backups} isDisabled={isWorking} onRestore={setAsked} />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
