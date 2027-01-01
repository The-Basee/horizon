import { expect, it } from 'vitest'
import { newPlace } from './lib/app.ts'
import { add, connect, expectPicture, exportPng, item, newProject } from './lib/hands.ts'

it('makes a picture by hand, from an empty project', async () => {
  const place = await newPlace('by-hand')
  const page = await place.open()

  await newProject(page, 'Online store')
  await add(page, 'React')
  await add(page, 'Go')
  await add(page, 'PostgreSQL')
  await connect(page, 'React', 'Go')
  await connect(page, 'Go', 'PostgreSQL')
  const file = await exportPng(page, place)

  expect(await item(page, 'React to Go').isExisting()).toBe(true)
  await expectPicture(page, file, 'by-hand.png')
})
