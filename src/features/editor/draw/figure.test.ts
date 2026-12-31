import { expect, it } from 'vitest'
import { markPath } from '@/scene/mark-path'
import { figure } from './edit'

it('has equal sides in every direction: a square or a circle', () => {
  expect(figure('ellipse', { x: 0, y: 0 }, { x: -50, y: 20 }, true)).toMatchObject({
    end: { x: -50, y: 50 },
  })
})

it('gives the same drawing from any corner', () => {
  const [a, b] = [
    { x: 0, y: 0 },
    { x: 80, y: 40 },
  ]
  for (const form of ['rectangle', 'diamond', 'ellipse'] as const) {
    const path = markPath(figure(form, a, b, false))
    expect(path).toBe(markPath(figure(form, b, a, false)))
    expect(path).toMatch(/^M[-\d. LQA]+Z$/)
  }
})
