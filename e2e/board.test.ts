import { expect, it } from 'vitest'
import { newPlace, type Page, until } from './lib/app.ts'
import { add, item, newProject } from './lib/hands.ts'

const title = (page: Page) => page.$('(//aside[@aria-label="Details"]//input)[1]')

it('keeps the title that is being written, and the size of a logo, when the app stops', async () => {
  const place = await newPlace('board')
  let page = await place.open()
  await newProject(page, 'Shop')
  await add(page, 'Go')
  const width = async () => (await item(page, 'Go').getSize()).width
  const before = await width()

  await item(page, 'Go').click()
  // the driver does not find the middle of a shape in an SVG
  const { x, y } = await page.execute(() => {
    const corner = document.querySelector('[data-handle=bottom-right]')?.getBoundingClientRect()
    return { x: (corner?.x ?? 0) + 5, y: (corner?.y ?? 0) + 5 }
  })
  await page
    .action('pointer')
    .move({ x: Math.round(x), y: Math.round(y) })
    .down()
    .move({ origin: 'pointer', x: 80, y: 80, duration: 300 })
    .up()
    .perform()
  await until('the logo is larger', async () => (await width()) > before + 40)
  await page.keys('Escape')
  await title(page).click()
  await page.keys('Payments')
  // the cursor is still in the field
  await until('it is saved', () => new Promise((next) => setTimeout(() => next(true), 1000)))
  await place.stopByForce()

  page = await place.open()
  await item(page, 'Go').waitForExist()
  expect(await title(page).getValue()).toBe('Payments')
  expect(await width()).toBeGreaterThan(before + 40)
})
