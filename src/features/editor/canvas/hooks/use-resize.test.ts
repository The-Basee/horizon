import { expect, it } from 'vitest'
import { resized } from './use-resize'

const logo = { id: 'a', name: 'A' }
/** A logo of 112 with one line under it. */
const box = { x: 100, y: 100, w: 112, h: 144 }

it('keeps the corner across the one that is held', () => {
  expect(resized(logo, box, 212, { x: 1, y: 1 })).toEqual({
    size: 212,
    rect: { x: 100, y: 100, w: 212, h: 244 },
  })
  expect(resized(logo, box, 212, { x: -1, y: -1 }).rect).toEqual({ x: 0, y: 0, w: 212, h: 244 })
})

it('stays in the limits, and keeps the width of the name', () => {
  expect(resized(logo, box, 5, { x: 1, y: 1 })).toEqual({
    size: 24,
    rect: { x: 100, y: 100, w: 112, h: 56 },
  })
  expect(resized(logo, box, 9000, { x: 1, y: 1 }).size).toBe(512)
  expect(resized({ ...logo, size: 24 }, { ...box, h: 56 }, 112, { x: 1, y: 1 }).rect).toEqual(box)
})
