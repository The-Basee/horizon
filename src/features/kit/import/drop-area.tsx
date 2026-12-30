import { cn } from 'cn'
import { Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { droppedFiles } from './files'

interface DropAreaProps {
  isBusy: boolean
  onFiles: (files: File[] | Promise<File[]>) => void
}

/** Drop files here, or choose them in the window of the system. */
export function DropArea({ isBusy, onFiles }: DropAreaProps) {
  const input = useRef<HTMLInputElement>(null)
  const [isOver, setIsOver] = useState(false)
  return (
    <section
      aria-label="Add images"
      onDragOver={(event) => {
        if (isBusy || !event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setIsOver(true)
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(event) => {
        setIsOver(false)
        if (isBusy) return
        event.preventDefault()
        onFiles(droppedFiles(event.dataTransfer))
      }}
      className={cn(
        'flex shrink-0 flex-col items-center gap-3 rounded-lg border border-input border-dashed p-6',
        isOver && 'border-ring bg-accent',
      )}
    >
      <p className="text-center text-muted-foreground">
        Drop files or a folder here, or paste an image or the text of an SVG.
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
      <Button variant="secondary" disabled={isBusy} onClick={() => input.current?.click()}>
        <Upload />
        Choose files
      </Button>
    </section>
  )
}
