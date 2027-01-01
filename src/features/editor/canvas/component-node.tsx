import type { NodeProps } from '@xyflow/react'
import { memo } from 'react'
import { ComponentShape } from '@/scene/component-shape'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { useAssetStore } from '@/stores/asset-store'
import tokens from '../../../../docs/design/tokens.json'
import { HiddenHandles } from './hidden-handles'
import { PinMark } from './pin-mark'
import { SCENE_IDS } from './scene-ids'
import { SelectedOutline } from './selected-outline'
import type { ComponentNode as ComponentNodeType } from './to-flow'

export const ComponentNode = memo(
  function ComponentNode({
    data: { component, size, text },
    selected,
  }: NodeProps<ComponentNodeType>) {
    const assets = useAssetStore((state) => state.assets)
    return (
      <>
        <svg aria-hidden width={size.w} height={size.h} className="overflow-visible">
          <ComponentShape
            component={component}
            rect={size}
            text={text}
            icon={iconOf(assets, component.icon, themes.dark)}
            theme={themes.dark}
            idPrefix={SCENE_IDS}
          />
          {selected ? <SelectedOutline size={size} radius={tokens.card.radius} /> : null}
        </svg>
        {component.pin ? <PinMark isSelected={selected} /> : null}
        <HiddenHandles />
      </>
    )
  },
  // React Flow moves the node: a new position is not a new drawing
  (before, after) => before.data === after.data && before.selected === after.selected,
)
