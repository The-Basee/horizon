import { type FormEvent, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { commands, type ProjectImage } from '@/ipc'
import { LIMITS } from '@/lib/text-limits'
import { DarkVersion } from './dark-version'
import { reasonOf } from './files'

interface ImageFormProps {
  image: ProjectImage
  onDone: () => void
  onChanged: () => Promise<void>
}

/** The names of an image, and its picture for the dark theme. */
export function ImageForm({ image, onDone, onChanged }: ImageFormProps) {
  const id = useId()
  const [name, setName] = useState(image.name)
  const [aliases, setAliases] = useState(image.aliases.join(', '))
  const [failure, setFailure] = useState<string | null>(null)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const others = aliases.split(',').filter((alias) => alias.trim() !== '')
    try {
      await commands.renameImage(image.key, name, others)
      await onChanged()
      onDone()
    } catch (error) {
      setFailure(reasonOf(error))
    }
  }

  return (
    <form
      aria-label={`Edit ${image.name}`}
      onSubmit={save}
      className="flex flex-col gap-3 rounded-lg bg-muted p-3"
    >
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-name`} className="font-medium text-muted-foreground text-xs">
          Name
        </label>
        <Input
          id={`${id}-name`}
          value={name}
          maxLength={LIMITS.name}
          autoFocus
          onFocus={({ target }) => target.select()}
          onChange={({ target }) => setName(target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-others`} className="font-medium text-muted-foreground text-xs">
          Other names, with commas
        </label>
        <Input
          id={`${id}-others`}
          value={aliases}
          placeholder="shop, store"
          onChange={({ target }) => setAliases(target.value)}
        />
      </div>
      <DarkVersion image={image} onChanged={onChanged} onFailure={setFailure} />
      {failure ? (
        <p role="alert" className="text-destructive">
          {failure}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={name.trim() === ''}>
          Save
        </Button>
      </div>
    </form>
  )
}
