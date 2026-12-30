import type { NodeProps } from '@xyflow/react'
import { memo } from 'react'
import { GroupFrame } from '@/scene/group-frame'
import { themes } from '@/scene/theme'
import tokens from '../../../../docs/design/tokens.json'
import { HiddenHandles } from './hidden-handles'
import { SCENE_IDS } from './scene-ids'
import { SelectedOutline } from './selected-outline'
import type { FrameNode as FrameNodeType } from './to-flow'

export const FrameNode = memo(
  function FrameNode({ data: { group, place, text }, selected }: NodeProps<FrameNodeType>) {
    return (
      <>
        <svg aria-hidden width={place.frame.w} height={place.frame.h} className="overflow-visible">
          <GroupFrame
            group={group}
            place={place}
            text={text}
            asset={undefined}
            theme={themes.dark}
            idPrefix={SCENE_IDS}
          />
          {selected ? <SelectedOutline size={place.frame} radius={tokens.group.radius} /> : null}
        </svg>
        <HiddenHandles />
      </>
    )
  },
  (before, after) => before.data === after.data && before.selected === after.selected,
)
