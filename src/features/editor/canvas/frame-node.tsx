import type { NodeProps } from '@xyflow/react'
import { memo } from 'react'
import { GroupFrame } from '@/scene/group-frame'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { useAssetStore } from '@/stores/asset-store'
import { HiddenHandles } from './hidden-handles'
import { SCENE_IDS } from './scene-ids'
import type { FrameNode as FrameNodeType } from './to-flow'

export const FrameNode = memo(
  function FrameNode({ data: { group, place, text } }: NodeProps<FrameNodeType>) {
    const assets = useAssetStore((state) => state.assets)
    return (
      <>
        <svg aria-hidden width={place.frame.w} height={place.frame.h} className="overflow-visible">
          <GroupFrame
            group={group}
            place={place}
            text={text}
            icon={iconOf(assets, group.icon, themes.dark)}
            theme={themes.dark}
            idPrefix={SCENE_IDS}
          />
        </svg>
        <HiddenHandles />
      </>
    )
  },
  (before, after) => before.data === after.data,
)
