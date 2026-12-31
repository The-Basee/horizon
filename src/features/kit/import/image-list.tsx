import type { ProjectImage } from '@/ipc'
import { ImageRow } from './image-row'

interface ImageListProps {
  images: ProjectImage[] | null
  /** The key of the image whose names are being changed. */
  editing: string | null
  onEdit: (key: string | null) => void
  onChanged: () => Promise<void>
}

/** The images that the project has, the last one first. */
export function ImageList({ images, editing, onEdit, onChanged }: ImageListProps) {
  if (!images) return null
  if (images.length === 0) {
    return <p className="text-muted-foreground">This project has no image yet.</p>
  }
  return (
    <ul aria-label="Images" className="-mx-4 min-h-24 overflow-auto px-4">
      {images.map((image) => (
        <ImageRow
          key={image.key}
          image={image}
          isEditing={image.key === editing}
          onEdit={(isEditing) => onEdit(isEditing ? image.key : null)}
          onChanged={onChanged}
        />
      ))}
    </ul>
  )
}
