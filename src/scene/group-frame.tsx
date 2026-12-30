import type { Group } from '@/ipc'
import type { Geometry, TextLines } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { GROUP_ICON } from '../layout/measure.ts'
import { groupNameRect } from './name-rect.ts'
import { type Icon, Picture } from './picture.tsx'
import { SceneText } from './scene-text.tsx'
import type { Theme } from './theme.ts'

interface GroupFrameProps {
  group: Group
  place: Geometry['groups'][string]
  text: TextLines
  icon: Icon | undefined
  theme: Theme
  idPrefix: string
}

export function GroupFrame({ group, place, text, icon, theme, idPrefix }: GroupFrameProps) {
  const { border, radius } = tokens.group
  const { frame, title } = place
  const { fill, border: line } = theme.groups[group.color ?? 'slate']
  const iconRect = { x: title.x, y: title.y, w: GROUP_ICON, h: GROUP_ICON }
  return (
    <g>
      <rect
        x={frame.x + border / 2}
        y={frame.y + border / 2}
        width={frame.w - border}
        height={frame.h - border}
        rx={radius - border / 2}
        fill={fill.color}
        fillOpacity={fill.opacity}
        stroke={line.color}
        strokeOpacity={line.opacity}
        strokeWidth={border}
        strokeDasharray={group.border === 'dashed' ? '6 4' : undefined}
      />
      {group.icon ? (
        <Picture icon={icon} name={group.name} rect={iconRect} theme={theme} idPrefix={idPrefix} />
      ) : null}
      <SceneText
        lines={text.name}
        x={groupNameRect(title, Boolean(group.icon)).x}
        top={title.y}
        style={tokens.text.caption}
        paint={theme.caption}
      />
    </g>
  )
}
