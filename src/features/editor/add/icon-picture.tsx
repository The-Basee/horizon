import { cn } from 'cn'
import type { Icon } from '@/scene/picture'

/** The picture of a result. Its name is beside it. */
export function IconPicture({ icon }: { icon: Icon | undefined }) {
  if (!icon) return <span />
  return (
    <img
      alt=""
      src={icon.href}
      // a dark icon cannot be read on the night without a light square
      className={cn('object-contain', icon.hasSquare && 'rounded-sm bg-foreground p-0.5')}
    />
  )
}
