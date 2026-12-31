import { useCallback, useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { type CloudPack, commands, errorMessage } from '@/ipc'
import { StopButton } from '../import/stop-button'
import { CloudRow } from './cloud-row'
import { useCloudImport } from './hooks/use-cloud-import'

interface CloudDialogProps {
  /** The project that is open, or `null`. */
  projectId: string | null
  onClose: () => void
}

/** The official icons of the clouds: the person downloads each pack, and Horizon reads it. */
export function CloudDialog({ projectId, onClose }: CloudDialogProps) {
  const [clouds, setClouds] = useState<CloudPack[]>([])
  const [failure, setFailure] = useState<string | null>(null)
  const read = useCallback(async () => {
    try {
      setClouds(await commands.listClouds())
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }, [])
  useEffect(() => void read(), [read])
  const { isBusy, progress, result, choose } = useCloudImport(projectId, read)

  return (
    <Dialog open onOpenChange={() => !isBusy && onClose()}>
      <DialogContent className="flex max-h-[calc(100%-2rem)] flex-col sm:max-w-xl">
        <DialogTitle>Official cloud icons</DialogTitle>
        <DialogDescription>
          Their owners do not let Horizon include them. Download a pack from its official page, then
          choose the ZIP here. The icons are then in all your projects.
        </DialogDescription>
        <ul aria-label="Clouds" className="-mx-4 min-h-0 overflow-auto px-4">
          {clouds.map((cloud) => (
            <CloudRow
              key={cloud.id}
              cloud={cloud}
              isBusy={isBusy}
              onOpenPage={() => {
                setFailure(null)
                commands.openLink(cloud.page).catch((error) => setFailure(errorMessage(error)))
              }}
              onChoose={() => choose(cloud)}
            />
          ))}
        </ul>
        {/* always there, so that a screen reader says the text when it arrives */}
        <div role="status" className="wrap-anywhere max-h-40 shrink-0 overflow-auto empty:hidden">
          {progress ? (
            <p>
              Adding {progress.done + 1} of {progress.total}…
            </p>
          ) : null}
          {result ? <p>{result.text}</p> : null}
          {result?.refused.map(({ name, reason }) => (
            <p key={name} className="text-destructive">
              {name}: {reason}
            </p>
          ))}
        </div>
        {progress ? <StopButton /> : null}
        {failure ? (
          <p role="alert" className="text-destructive">
            {failure}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
