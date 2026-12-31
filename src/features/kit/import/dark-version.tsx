import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { commands, type ProjectImage } from '@/ipc'
import { reloadAsset } from '@/stores/asset-store'
import { bytesOf, reasonOf } from './files'

interface DarkVersionProps {
  image: ProjectImage
  onChanged: () => Promise<void>
  onFailure: (reason: string | null) => void
}

/** The picture that replaces an image on a dark diagram. */
export function DarkVersion({ image: { key, has_dark }, onChanged, onFailure }: DarkVersionProps) {
  const input = useRef<HTMLInputElement>(null)
  const change = async (file: File | null) => {
    onFailure(null)
    try {
      await commands.setDarkVersion(key, file && (await bytesOf(file)))
      await reloadAsset(key)
      await onChanged()
    } catch (error) {
      onFailure(reasonOf(error))
    }
  }
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-muted-foreground">
        {has_dark ? 'Has a version for dark diagrams' : 'The same on light and dark diagrams'}
      </span>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="File of the dark version"
        accept=".svg,.png,.jpg,.jpeg,.webp"
        onChange={({ target }) => {
          const [file] = target.files ?? []
          if (file) void change(file)
          target.value = ''
        }}
      />
      {has_dark ? (
        <Button type="button" variant="ghost" onClick={() => change(null)}>
          Remove
        </Button>
      ) : null}
      <Button type="button" variant="secondary" onClick={() => input.current?.click()}>
        {has_dark ? 'Replace' : 'Add a dark version'}
      </Button>
    </div>
  )
}
