import { cn } from 'cn'
import { FileArchive, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { ImageFile } from './files'
import { useDroppedFiles } from './hooks/use-dropped-files'

interface DropAreaProps {
  isBusy: boolean
  onFiles: (files: ImageFile[]) => void
  onChooseZip: () => void
}

/** Drop files here, or choose them in the window of the system. */
export function DropArea({ isBusy, onFiles, onChooseZip }: DropAreaProps) {
  const input = useRef<HTMLInputElement>(null)
  const area = useRef<HTMLElement>(null)
  const [isOver, setIsOver] = useState(false)
  useDroppedFiles(area, {
    onOver: (under) => setIsOver(under !== null && !isBusy),
    onDrop: onFiles,
  })
  return (
    <section
      ref={area}
      aria-label="Add images"
      className={cn(
        'flex shrink-0 flex-col items-center gap-3 rounded-lg border border-input border-dashed p-6',
        isOver && 'border-ring bg-accent',
      )}
    >
      <p className="text-center text-muted-foreground">
        Drop files, a folder or a ZIP here, or paste an image or the text of an SVG.
      </p>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        aria-label="Image files"
        accept=".svg,.png,.jpg,.jpeg,.webp"
        onChange={({ target }) => {
          onFiles(Array.from(target.files ?? []))
          // the same file can be chosen again after a change
          target.value = ''
        }}
      />
      <div className="flex gap-2">
        <Button variant="secondary" disabled={isBusy} onClick={() => input.current?.click()}>
          <Upload />
          Choose files
        </Button>
        <Button variant="secondary" disabled={isBusy} onClick={onChooseZip}>
          <FileArchive />
          Choose a ZIP
        </Button>
      </div>
    </section>
  )
}
