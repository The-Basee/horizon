import { expect, it } from 'vitest'
import type { Geometry, Rect } from '@/layout'
import { mix } from './mix'

const rect = (x: number, w = 100): Rect => ({ x, y: 0, w, h: 60 })
const geometry = (parts: Partial<Geometry>): Geometry => ({
  revision: 1,
  bounds: rect(0),
  boxes: {},
  groups: {},
  routes: {},
  text: {},
  ...parts,
})

it('moves and resizes, in whole pixels', () => {
  const from = geometry({
    boxes: { a: rect(0) },
    groups: { g: { frame: rect(0, 200), title: rect(16) } },
  })
  const to = geometry({
    boxes: { a: rect(101) },
    groups: { g: { frame: rect(100, 400), title: rect(116) } },
  })

  const half = mix(from, to, 0.5)

  expect(half.boxes.a).toEqual(rect(51))
  expect(half.groups.g).toEqual({ frame: rect(50, 300), title: rect(66) })
  expect(mix(from, to, 1)).toEqual(to)
})

it('puts a new item at its place at once, and forgets a removed one', () => {
  const from = geometry({ boxes: { gone: rect(0) } })
  const to = geometry({ boxes: { created: rect(300) } })

  expect(mix(from, to, 0.1).boxes).toEqual({ created: rect(300) })
})
