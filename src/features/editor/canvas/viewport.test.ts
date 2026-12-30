import { expect, it } from 'vitest'
import { fitTo, SMALLEST_AT_OPENING } from './viewport'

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
