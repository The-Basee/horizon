import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { IconButton } from '@/components/icon-button'
import type { ProjectImage } from '@/ipc'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { useAssetStore } from '@/stores/asset-store'
import { DeleteQuestion } from './delete-question'
import { ImageForm } from './image-form'

interface ImageRowProps {
  image: ProjectImage
  isEditing: boolean
  onEdit: (isEditing: boolean) => void
  onChanged: () => Promise<void>
}

export function ImageRow({ image, isEditing, onEdit, onChanged }: ImageRowProps) {
  const { key, name, aliases } = image
  const [isDeleting, setIsDeleting] = useState(false)
  const assets = useAssetStore((state) => state.assets)
  return (
    <li className="flex flex-col gap-3 border-t py-2.5 first:border-t-0">
      <div className="flex items-center gap-3">
        <span className="size-8 shrink-0">
          <img
            alt=""
            src={iconOf(assets, key, themes.dark)?.href}
            className="size-full object-contain"
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{name}</p>
          <p className="truncate text-muted-foreground text-xs empty:hidden">
            {aliases.join(', ')}
          </p>
        </div>
        <IconButton
          icon={Pencil}
          label={`Edit ${name}`}
          aria-expanded={isEditing}
          onClick={() => {
            setIsDeleting(false)
            onEdit(!isEditing)
          }}
        />
        <IconButton
          icon={Trash2}
          label={`Delete ${name}`}
          aria-expanded={isDeleting}
          onClick={() => {
            onEdit(false)
            setIsDeleting(!isDeleting)
          }}
        />
      </div>
      {isDeleting ? (
        <DeleteQuestion image={image} onCancel={() => setIsDeleting(false)} onDeleted={onChanged} />
      ) : isEditing ? (
        <ImageForm image={image} onDone={() => onEdit(false)} onChanged={onChanged} />
      ) : null}
    </li>
  )
}
