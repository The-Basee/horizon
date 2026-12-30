import { expect, it } from 'vitest'
import { packInRows } from './rows'

it('puts 5 boxes in rows of 3, without overlap', () => {
  const box = { w: 100, h: 60 }

  const { size, corners } = packInRows([box, { w: 40, h: 90 }, box, box, box], 10)

  expect(corners).toEqual([
    { x: 0, y: 0 },
    { x: 110, y: 0 },
    { x: 160, y: 0 },
    { x: 0, y: 100 },
    { x: 110, y: 100 },
  ])
  expect(size).toEqual({ w: 260, h: 160 })
})

it('takes no place for no box', () => {
  expect(packInRows([], 10)).toEqual({ size: { w: 0, h: 0 }, corners: [] })
})
