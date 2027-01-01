import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect } from 'vitest'
import { type Page, type Place, until } from './app.ts'

/** What a person does, found by what they read. */

/** The first one: a project has its button in the sidebar and in its title. */
const button = (page: Page, name: string) =>
  page.$(`(//button[@aria-label="${name}" or normalize-space()="${name}"])[1]`)

export async function press(page: Page, name: string) {
  const found = button(page, name)
  await found.waitForClickable()
  await found.click()
}

/** An item of the diagram, selected or not. */
export const item = (page: Page, name: string) =>
  page.$(
    `//*[@aria-label="Diagram"]//*[@aria-label="${name}" or starts-with(@aria-label, "${name}, ")]`,
  )

export async function newProject(page: Page, name: string) {
  await press(page, 'New project')
  await until('the name can be written', () =>
    page.execute(() => document.activeElement?.getAttribute('aria-label') === 'Project name'),
  )
  // the driver does not always see that the name is selected: one more Backspace changes nothing
  await page.keys(Array.from('Untitled', () => 'Backspace'))
  await page.keys(name)
  await page.keys('Enter')
  await button(page, name).waitForDisplayed()
}

/** Press A, type a name, choose the first icon. */
export async function add(page: Page, name: string) {
  await page.keys('a')
  const field = page.$('input[placeholder][role=combobox]')
  await field.waitForDisplayed()
  await field.setValue(name)
  const first = page.$('[role=option][aria-selected=true]')
  await until(`an icon for ${name}`, async () => (await first.getText()).includes(name))
  await page.keys('Enter')
  await field.waitForExist({ reverse: true })
  await item(page, name).waitForDisplayed()
}

/** Press R, then Enter on one component and on the other: a drag would miss what the layout still moves. */
export async function connect(page: Page, from: string, to: string) {
  await page.keys('r')
  for (const end of [from, to]) {
    const found = await item(page, end).getElement()
    await page.execute((element) => (element as unknown as HTMLElement).focus(), found)
    await page.keys('Enter')
  }
  await item(page, `${from} to ${to}`).waitForExist()
  // its label comes first, and stays empty
  await page.keys('Escape')
}

/** The file that the person finds in the folder of the downloads. */
export async function exportPng(page: Page, place: Place) {
  await press(page, 'Export')
  await press(page, 'Export PNG')
  const answer = page.$('//*[@role="dialog"]//*[contains(text(), "Saved as")]')
  await answer.waitForDisplayed()
  const name = /Saved as (.+?\.png)\./.exec(await answer.getText())?.[1] ?? ''
  await page.keys('Escape')
  await page.$('[role=dialog]').waitForExist({ reverse: true })
  return join(place.downloads, name)
}

/** Until the picture is the right one: on a slow computer, the fonts can arrive after the first layout. */
export const expectExport = (page: Page, place: Place, reference: string) =>
  until(`the picture ${reference}`, async () => {
    await expectPicture(page, await exportPng(page, place), reference)
    return true
  })

/** The same picture, not the same bytes: the last digit of a curve is not the same on each system. */
export async function expectPicture(page: Page, file: string, reference: string) {
  const expected = resolve('e2e/references', reference)
  if (process.env.E2E_UPDATE) copyFileSync(file, expected)
  expect(existsSync(expected), `${expected} is there`).toBe(true)
  const [made, wanted] = [file, expected].map((path) => readFileSync(path).toString('base64'))
  const different = await page.execute(
    async (made: string, wanted: string) => {
      const pixelsOf = async (data: string) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const canvas = new OffscreenCanvas(image.width, image.height)
        const context = canvas.getContext('2d')
        context?.drawImage(image, 0, 0)
        return context?.getImageData(0, 0, image.width, image.height)
      }
      const [a, b] = [await pixelsOf(made), await pixelsOf(wanted)]
      if (!a || !b) return 'it cannot be read'
      if (a.width !== b.width || a.height !== b.height)
        return `${a.width} × ${a.height}, and not ${b.width} × ${b.height}`
      let count = 0
      for (let at = 0; at < a.data.length; at += 4) {
        const far = [0, 1, 2, 3].some(
          (part) => Math.abs((a.data[at + part] ?? 0) - (b.data[at + part] ?? 0)) > 32,
        )
        if (far) count++
      }
      return count / (a.width * a.height)
    },
    made ?? '',
    wanted ?? '',
  )
  if (typeof different === 'string') throw new Error(`${file} is not like ${expected}: ${different}`)
  expect(different, `${file} is like ${expected}`).toBeLessThan(0.001)
}
