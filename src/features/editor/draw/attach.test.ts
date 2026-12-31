import { expect, it } from 'vitest'
import type { Mark } from '@/ipc'
import { closestOn, followTargets, pointOn, type Target, targetsOf } from '@/scene/attach'
import { cornersOfFigure } from '@/scene/mark-path'
import { withHandle } from './edit'
import { targetAt } from './target-at'

const CIRCLE: Target = {
  id: 'circle',
  form: 'ellipse',
  start: { x: 0, y: 0 },
  end: { x: 200, y: 100 },
}
const NOTHING = { boxes: {}, groups: {} }

it('finds the closest place on the border, also of a turned shape', () => {
  expect(pointOn(CIRCLE, closestOn(CIRCLE, { x: 100, y: 20 }).at)).toEqual({ x: 100, y: 0 })
  expect(pointOn(CIRCLE, closestOn(CIRCLE, { x: 260, y: 50 }).at)).toEqual({ x: 200, y: 50 })
  const upright = { ...CIRCLE, angle: 90 }
  expect(pointOn(upright, closestOn(upright, { x: 100, y: 200 }).at)).toEqual({ x: 100, y: 150 })
  // on the ellipse, wherever the point is
  for (const to of [
    { x: 10, y: 90 },
    { x: 190, y: -40 },
    { x: 101, y: 51 },
  ]) {
    const { x, y } = pointOn(CIRCLE, closestOn(CIRCLE, to).at)
    expect(((x - 100) / 100) ** 2 + ((y - 50) / 50) ** 2).toBeCloseTo(1, 1)
  }
})

it('prefers a component to the large shape around it, and nothing far from a border', () => {
  const around: Mark = {
    id: 'around',
    color: 'slate',
    shape: {
      type: 'figure',
      form: 'rectangle',
      start: { x: -300, y: -300 },
      end: { x: 600, y: 600 },
    },
  }
  const targets = targetsOf([around], { boxes: { api: { x: 0, y: 0, w: 184, h: 60 } }, groups: {} })

  expect(targetAt(targets, { x: 90, y: 30 }, 1)?.target.id).toBe('api')
  expect(targetAt(targets, { x: 300, y: 300 }, 1)).toBeNull()
  expect(targetAt(targets, { x: 590, y: 300 }, 1)?.target.id).toBe('around')
})

it('follows a component that moved, and stays when it is gone', () => {
  const arrow: Mark = {
    id: 'arrow',
    color: 'slate',
    shape: {
      type: 'arrow',
      line: 'straight',
      start: { x: 0, y: 0 },
      bend: { x: 50, y: 0 },
      end: { x: 100, y: 0 },
      to: { id: 'api', at: { x: 0, y: 500 } },
    },
  }
  const api = { x: 200, y: 100, w: 184, h: 60 }
  const [moved] = followTargets([arrow], targetsOf([], { boxes: { api }, groups: {} }))

  expect(moved?.shape).toMatchObject({ start: { x: 0, y: 0 }, end: { x: 200, y: 130 } })
  expect(followTargets([arrow], targetsOf([], NOTHING))[0]).toBe(arrow)
})

it('keeps the opposite corner of a turned shape in its place', () => {
  const { start, end: corner } = CIRCLE
  const figure = {
    type: 'figure' as const,
    form: 'rectangle' as const,
    start,
    end: corner,
    angle: 30,
  }
  const [before] = cornersOfFigure(figure)

  const next = withHandle(figure, 'end', { x: 260, y: 220 })

  if (next.type !== 'figure') throw new Error('not a figure')
  const [after, , end] = cornersOfFigure(next)
  expect(
    Math.hypot((after?.x ?? 0) - (before?.x ?? 0), (after?.y ?? 0) - (before?.y ?? 0)),
  ).toBeLessThan(1.5)
  expect(Math.hypot((end?.x ?? 0) - 260, (end?.y ?? 0) - 220)).toBeLessThan(1.5)
})
