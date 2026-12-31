import { expect, it } from 'vitest'
import type { Group } from '@/ipc'
import { GROUP_STYLES, styleOf, stylePatch } from './group-style'

const GROUP: Group = { id: 'backend', name: 'Backend' }

it.each(GROUP_STYLES)('group_style_applies: $name', (style) => {
  const { icon, color, border } = style

  expect(stylePatch(GROUP, style)).toEqual({ icon, color, border })
  expect(styleOf({ ...GROUP, ...stylePatch(GROUP, style) })).toBe(style)
})

it('keeps the icon the person chose, and changes the one of another style', () => {
  const [first, second] = GROUP_STYLES as [(typeof GROUP_STYLES)[0], (typeof GROUP_STYLES)[0]]
  const { icon, color, border } = second

  expect(stylePatch({ ...GROUP, icon: 'redis' }, second)).toEqual({ color, border })
  expect(styleOf({ ...GROUP, icon: 'redis', color, border })).toBe(second)
  expect(stylePatch({ ...GROUP, icon: first.icon }, second)).toEqual({ icon, color, border })
})

it('has no style when only the colour is the same', () => {
  expect(styleOf(GROUP)).toBeUndefined()
  expect(styleOf({ ...GROUP, color: 'green' })).toBeUndefined()
})
