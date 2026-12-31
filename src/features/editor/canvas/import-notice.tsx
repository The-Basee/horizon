import { X } from 'lucide-react'
import { IconButton } from '@/components/icon-button'
import { Button } from '@/components/ui/button'
import { forgetReport, openImport, summaryOf, useImportStore } from '@/features/kit'
import { Notice } from './notice'

interface ImportNoticeProps {
  projectId: string
  /** What a drop would do now. */
  hint: string | null
  /** The button that had the focus is gone. */
  onClose: () => void
}

/** What happens to the images that the person drops or pastes on the canvas. */
export function ImportNotice({ projectId, hint, onClose }: ImportNoticeProps) {
  const { openId, projectId: importedId, progress, report } = useImportStore()
  if (hint) {
    return (
      <Notice>
        <span className="min-w-0 truncate py-1.5 pe-2.5">{hint}</span>
      </Notice>
    )
  }
  // the window of the images says it itself
  if (openId !== null || importedId !== projectId) return null
  if (progress && progress.total > 1) {
    return (
      <Notice>
        <span className="py-1.5 pe-2.5">
          Adding {progress.done + 1} of {progress.total}…
        </span>
      </Notice>
    )
  }
  if (!report) return null
  return (
    <Notice>
      <span className="wrap-anywhere">{summaryOf(report)}</span>
      <Button variant="secondary" onClick={() => openImport(projectId)}>
        Details
      </Button>
      <IconButton
        icon={X}
        label="Close"
        onClick={() => {
          forgetReport()
          onClose()
        }}
      />
    </Notice>
  )
}
