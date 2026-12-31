import { expect, it } from 'vitest'
import { check } from './layout.ts'
import { layOutPins, PINNED } from './pins.ts'

it.each(Object.keys(PINNED))('%s has no defect with three pins, dropped or tidied up', async (name) => {
  const { diagram, dropped, tidied } = await layOutPins(name)

  for (const geometry of [dropped, tidied]) {
    expect(check(diagram, geometry).defects).toEqual([])
    for (const { id, pin } of diagram.components ?? []) if (pin) expect(geometry.boxes[id]).toMatchObject(pin)
  }
})
