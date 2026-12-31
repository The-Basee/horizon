import { expect, it } from 'vitest'
import { fitTo, isFitted, reveal, SMALLEST_AT_OPENING } from './viewport'

const pane = { width: 1096, height: 696 }

it('shows the whole diagram in the middle', () => {
  const view = fitTo({ x: 100, y: 0, w: 2000, h: 200 }, pane)

  expect(view).toEqual({ zoom: 0.5, x: 48 - 50, y: 348 - 50 })
})

it('never shows a small diagram larger than its real size', () => {
  expect(fitTo({ x: 0, y: 0, w: 184, h: 60 }, pane)).toEqual({ zoom: 1, x: 456, y: 318 })
})

it('opens a very large diagram at 25%, on its top left', () => {
  const bounds = { x: -400, y: 80, w: 20_000, h: 16_000 }

  expect(fitTo(bounds, pane, SMALLEST_AT_OPENING)).toEqual({ zoom: 0.25, x: 148, y: 28 })
  expect(fitTo(bounds, pane).zoom).toBe(0.1)
})

it.each([
  ['whole on the screen', { x: 0, y: 0 }, null],
  ['at the very edge', { x: 912, y: 636 }, null],
  ['cut on the right', { x: 1000, y: 0 }, { x: -136, y: 0, zoom: 1 }],
  ['above and on the left', { x: -500, y: -300 }, { x: 548, y: 348, zoom: 1 }],
  ['far under', { x: 0, y: 5000 }, { x: 0, y: -4412, zoom: 1 }],
])('moves only for a new item that is not in view: %s', (_, at, expected) => {
  expect(reveal({ ...at, w: 184, h: 60 }, { x: 0, y: 0, zoom: 1 }, pane)).toEqual(expected)
})

it('knows a view that still shows the whole diagram', () => {
  const bounds = { x: 10, y: 20, w: 2000, h: 900 }
  const pane = { width: 1000, height: 700 }
  const view = fitTo(bounds, pane)

  expect(isFitted(view, bounds, pane)).toBe(true)
  expect(isFitted({ ...view, x: view.x + 40 }, bounds, pane)).toBe(false)
  expect(isFitted(view, bounds, { width: 600, height: 700 })).toBe(false)
})
