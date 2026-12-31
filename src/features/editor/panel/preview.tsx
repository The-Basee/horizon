import type { Component } from '@/ipc'
import type { Geometry } from '@/layout'
import { ComponentShape } from '@/scene/component-shape'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { useAssetStore } from '@/stores/asset-store'
import { SCENE_IDS } from '../canvas/scene-ids'

interface PreviewProps {
  component: Component
  /** What the canvas shows, whose sizes and lines are used again. */
  geometry: Geometry | null
}

/** The selected component as it is drawn on the canvas, whatever the zoom. */
export function Preview({ component, geometry }: PreviewProps) {
  const assets = useAssetStore((state) => state.assets)
  const box = geometry?.boxes[component.id]
  const text = geometry?.text[component.id]
  return (
    <div className="flex h-33 shrink-0 items-center justify-center rounded-xl bg-glass-panel p-4">
      {box && text ? (
        <svg
          aria-hidden
          viewBox={`0 0 ${box.w} ${box.h}`}
          width={box.w}
          height={box.h}
          className="max-h-full max-w-full overflow-visible"
        >
          <ComponentShape
            component={component}
            rect={{ ...box, x: 0, y: 0 }}
            text={text}
            icon={iconOf(assets, component.icon, themes.dark)}
            theme={themes.dark}
            idPrefix={SCENE_IDS}
          />
        </svg>
      ) : null}
    </div>
  )
}
