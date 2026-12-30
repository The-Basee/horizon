import { cn } from 'cn'
import type { AssetData } from '@/ipc'

/** The picture of a result. Its name is beside it. */
export function IconPicture({ asset }: { asset: AssetData | undefined }) {
  if (!asset) return <span />
  return (
    <img
      alt=""
      src={asset.dark ?? asset.light}
      // a dark icon cannot be read on the night without a light square
      className={cn(
        'object-contain',
        asset.background === 'light' && 'rounded-sm bg-foreground p-0.5',
      )}
    />
  )
}
