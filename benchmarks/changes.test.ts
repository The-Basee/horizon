import { expect, it } from 'vitest'
import { changeNames, layOutChange } from './changes.ts'
import { check } from './layout.ts'

const parts: number[] = []

it.each(changeNames)('%s has no defect', async (name) => {
  const { after, next, part } = await layOutChange(name)
  parts.push(part)

  expect(check(after, next).defects).toEqual([])
})

it('moves fewer than 20 % of the components in at least 80 % of the changes', () => {
  expect(parts).toHaveLength(30)
  expect(parts.filter((part) => part < 0.2).length).toBeGreaterThanOrEqual(24)
})
