import { expect, it } from 'vitest'
import { newPlace } from './lib/app.ts'
import { add, connect, item, newProject, press } from './lib/hands.ts'

it('loses nothing when it is stopped by force', async () => {
  const place = await newPlace('forced-stop')
  const before = await place.open()
  await newProject(before, 'Online store')
  await add(before, 'Redis')
  await add(before, 'Go')
  await connect(before, 'Go', 'Redis')
  await place.stopByForce()

  const after = await place.open()
  await press(after, 'Online store')

  await item(after, 'Go to Redis').waitForExist()
  expect(await item(after, 'Redis').isExisting()).toBe(true)
})
