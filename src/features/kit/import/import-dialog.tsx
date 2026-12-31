import { useCallback, useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { loadKit } from '@/stores/kit-store'
import { useProjectStore } from '@/stores/project-store'
import { DropArea } from './drop-area'
import { type ImageFile, pastedFiles } from './files'
import { useImages } from './hooks/use-images'
import { ImageList } from './image-list'
import { closeImport, importFiles, importZip, useImportStore } from './import-store'
import { ManyFiles } from './many-files'
import { ReportText } from './report-text'
import { StopButton } from './stop-button'

/** The images of a project: add some, name them, delete them. `openImport` opens it from anywhere. */
export function ImportDialog() {
  const openId = useImportStore((state) => state.openId)
  if (openId === null) return null
  return <ProjectImages key={openId} projectId={openId} />
}

function isText(target: EventTarget | null) {
  return target instanceof Element && target.closest('input, textarea') !== null
}

function ProjectImages({ projectId }: { projectId: string }) {
  const project = useProjectStore(({ projects }) => projects.find(({ id }) => id === projectId))
  const { progress, report, waiting } = useImportStore()
  const { images, failure, reload } = useImages(projectId, report)
  const [editing, setEditing] = useState<string | null>(null)

  const add = useCallback(
    async (files: ImageFile[], isSure = false) => {
      const added = await importFiles(projectId, files, isSure)
      // one image: its name comes next
      const [first] = added
      if (first && added.length === 1) setEditing(first.key)
    },
    [projectId],
  )

  const handleChange = async () => {
    await reload()
    void loadKit(projectId)
  }

  useEffect(() => {
    // on the window: WebKit sends it to the page when no text has the focus
    const handlePaste = (event: ClipboardEvent) => {
      if (isText(event.target) || isText(document.activeElement)) return
      const files = pastedFiles(event.clipboardData)
      if (!files) return
      event.preventDefault()
      void files.then((images) => add(images))
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [add])

  return (
    <Dialog open onOpenChange={closeImport}>
      <DialogContent className="flex max-h-[calc(100%-2rem)] flex-col sm:max-w-xl">
        <DialogTitle className="truncate pe-8">Images of {project?.name}</DialogTitle>
        <DialogDescription>
          SVG, PNG, JPG or WebP, at most 5 MB each. You and your agent find them by name, in this
          project.
        </DialogDescription>
        {waiting ? (
          <ManyFiles count={waiting.length} onAdd={() => add(waiting, true)} />
        ) : (
          <DropArea
            isBusy={progress !== null}
            onFiles={add}
            onChooseZip={() => void importZip(projectId)}
          />
        )}
        <ReportText progress={progress} report={report} />
        {progress?.canStop ? <StopButton /> : null}
        {failure ? (
          <p role="alert" className="text-destructive">
            {failure}
          </p>
        ) : null}
        <ImageList images={images} editing={editing} onEdit={setEditing} onChanged={handleChange} />
      </DialogContent>
    </Dialog>
  )
}
