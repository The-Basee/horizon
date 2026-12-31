import type { Diagram } from '@/ipc'
import type { Geometry } from '@/layout'
import { drawnPicture } from '@/lib/drawn-picture'
import { SceneFile } from '@/scene/scene-file'
import { useAssetStore } from '@/stores/asset-store'
import { useDrawingStore } from '@/stores/drawing-store'
import { imageKind } from './address'

export type LivePicture = { diagram: Diagram; geometry: Geometry }

interface PictureProps {
  address: string
  /** The text that replaces it. */
  alt: string
  /** The diagram as it is now. `null` when it has nothing to show. */
  live: LivePicture | null
}

/** An image of the document. It is inside a paragraph, so all of it is inline elements. */
export function Picture({ address, alt, live }: PictureProps) {
  const assets = useAssetStore((state) => state.assets)
  const marks = useDrawingStore((state) => state.marks)
  const kind = imageKind(address)

  if (kind === 'inside') return <img src={address} alt={alt} className="max-w-full rounded-lg" />
  if (kind === 'diagram' && live) {
    return (
      <span
        role="img"
        aria-label={alt || 'Diagram'}
        className="my-2 block overflow-hidden rounded-lg border [&>svg]:h-auto [&>svg]:w-full"
      >
        <SceneFile {...drawnPicture(live, marks)} theme="dark" assets={assets} />
      </span>
    )
  }
  return (
    <span className="my-1 inline-flex max-w-full flex-wrap items-baseline gap-x-2 rounded-lg border px-2.5 py-1">
      {alt ? <span className="text-foreground">{alt}</span> : null}
      <span className="min-w-0 font-mono text-xs wrap-anywhere">{address || 'No address'}</span>
      <span className="text-tertiary-foreground text-xs">
        {kind === 'diagram' ? 'No picture of the diagram yet' : 'Not loaded'}
      </span>
    </span>
  )
}
