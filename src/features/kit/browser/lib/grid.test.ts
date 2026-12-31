import { expect, it } from 'vitest'
import type { KitIcon } from '@/ipc'
import { columnsIn, moveTo, place, rowsBetween, spanOf } from './grid'

const icons = (count: number) => Array.from({ length: count }, () => ({}) as KitIcon)
/** Five columns: 0 to 6 in two rows, then 7 and 8, then 9 to 13. */
const sections = place(
  [7, 2, 5].map((count, at) => ({ title: `${at}`, icons: icons(count) })),
  5,
)

it('has as many columns as the width allows, and one at least', () => {
  expect([0, 508, 812].map(columnsIn)).toEqual([1, 4, 6])
})

it('puts a section under the other as in the design', () => {
  expect(sections.map(({ top, first }) => [top, first])).toEqual([
    [0, 0],
    [244, 7],
    [388, 9],
  ])
})

it('draws only the rows on the screen, and each one once', () => {
  const [large] = place([{ title: 'All', icons: icons(5000) }], 5)
  if (!large) throw new Error('no section')

  expect(rowsBetween(large, 5, 0, 600)).toEqual({ start: 0, end: 6 })
  expect(rowsBetween(large, 5, 50_000, 50_600)).toEqual({ start: 499, end: 506 })
  expect(rowsBetween(large, 5, 200_000, 200_600)).toEqual({ start: 1000, end: 1000 })
})

it.each([
  ['ArrowRight', 6, 7],
  ['ArrowRight', 13, 13],
  ['ArrowLeft', 7, 6],
  ['ArrowDown', 1, 6],
  // a shorter row: its last icon
  ['ArrowDown', 4, 6],
  ['ArrowDown', 6, 8],
  ['ArrowDown', 13, 13],
  ['ArrowUp', 12, 8],
  ['ArrowUp', 7, 5],
  ['ArrowUp', 2, 2],
  ['Home', 9, 0],
  ['End', 0, 13],
  ['a', 0, null],
])('%s goes from icon %i to %s', (key, from, to) => {
  expect(moveTo(sections, 5, from, key)).toBe(to)
})

it('shows the title with the first row', () => {
  expect(spanOf(sections, 5, 7)).toEqual({ top: 244, bottom: 362 })
  expect(spanOf(sections, 5, 6)).toEqual({ top: 130, bottom: 218 })
})
