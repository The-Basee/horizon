import { expect, it } from 'vitest'
import { placeBox } from './place'

const pane = { x: 260, y: 60, w: 1172, h: 832 }
const item = (x: number, y: number, w = 184) => ({ x, y, w, h: 60 })

it.each([
  ['on the right of the canvas without a selection', null, { x: 1100, y: 392.8 }],
  ['after the selection', item(400, 300), { x: 600, y: 300 }],
  ['before it when there is no room after', item(1200, 300), { x: 868, y: 300 }],
  ['on the right when there is no room on either side', item(300, 300, 1100), { x: 1100, y: 300 }],
  ['inside the canvas when the selection is out of view', item(-900, -500), { x: 276, y: 76 }],
  ['inside the canvas when the selection is far after it', item(5000, 5000), { x: 1100, y: 876 }],
])('is %s', (_, selected, expected) => {
  expect(placeBox(selected, pane)).toEqual(expected)
})
