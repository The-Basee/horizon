import type { Diagram } from '@/ipc'
import type { Geometry } from '@/layout'
import { parentsOf } from '../layout/tree.ts'
import { Card } from './card.tsx'
import { Connection } from './connection.tsx'
import { GroupFrame } from './group-frame.tsx'
import { IconItem } from './icon-item.tsx'
import { IllustrationItem } from './illustration-item.tsx'
import { Label } from './label.tsx'
import { type Assets, assetOf } from './picture.tsx'
import { SceneDefs } from './scene-defs.tsx'
import { type ThemeName, themes } from './theme.ts'
import { Title } from './title.tsx'

interface SceneProps {
  diagram: Diagram
  geometry: Geometry
  theme: ThemeName
  assets: Assets
  /** Starts every id, so that two pictures on one page do not mix. */
  idPrefix: string
  hasTitle?: boolean
}

const SHAPES = { card: Card, icon: IconItem, illustration: IllustrationItem }

/**
 * A whole diagram as SVG elements, for the canvas and for the export: attributes only, no class and
 * no hook. An item that the geometry does not have yet is left out.
 */
export function Scene({ diagram, geometry, theme: name, assets, idPrefix, hasTitle }: SceneProps) {
  const theme = themes[name]
  const { boxes, groups, routes, text } = geometry
  const parents = parentsOf(diagram)
  const depth = (id: string) => parents.get(id)?.length ?? 0
  // from outside to inside
  const frames = (diagram.groups ?? []).toSorted((a, b) => depth(a.id) - depth(b.id))
  const connections = (diagram.connections ?? []).flatMap((connection) => {
    const route = routes[connection.id]
    return route ? [{ connection, route }] : []
  })
  return (
    <g>
      <SceneDefs theme={theme} idPrefix={idPrefix} />
      {frames.map((group) => {
        const place = groups[group.id]
        const lines = text[group.id]
        const asset = assetOf(assets, group.icon)
        return place && lines ? (
          <GroupFrame key={group.id} {...{ group, place, text: lines, asset, theme, idPrefix }} />
        ) : null
      })}
      {connections.map(({ connection, route }) => (
        <Connection key={connection.id} connection={connection} route={route} theme={theme} />
      ))}
      {connections.map(({ connection, route }) =>
        route.label ? <Label key={connection.id} label={route.label} theme={theme} /> : null,
      )}
      {(diagram.components ?? []).map((component) => {
        const rect = boxes[component.id]
        const lines = text[component.id]
        const asset = assetOf(assets, component.icon)
        const Shape = SHAPES[component.form ?? 'card']
        return rect && lines ? (
          <Shape key={component.id} {...{ component, rect, text: lines, asset, theme, idPrefix }} />
        ) : null
      })}
      {hasTitle ? <Title diagram={diagram} bounds={geometry.bounds} theme={theme} /> : null}
    </g>
  )
}
