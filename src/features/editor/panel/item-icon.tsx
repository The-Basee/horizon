import { Shapes } from 'lucide-react'
import { IconPicture } from '@/components/icon-picture'
import type { AssetKey } from '@/ipc'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { useAssetStore } from '@/stores/asset-store'

/** The icon of an item, as large as its parent. The generic one when it has none. */
export function ItemIcon({ icon }: { icon: AssetKey | null | undefined }) {
  const picture = iconOf(
    useAssetStore((state) => state.assets),
    icon,
    themes.dark,
  )
  return (
    <span aria-hidden className="block size-full text-muted-foreground [&>*]:size-full">
      {picture ? <IconPicture icon={picture} /> : <Shapes className="size-full" />}
    </span>
  )
}
