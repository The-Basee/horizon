import { expect, it } from 'vitest'
import { Key } from 'webdriverio'
import { newPlace } from './lib/app.ts'
import { add, expectPicture, exportPng, newProject } from './lib/hands.ts'

const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#e4572e"/><path d="M7 12h10M12 7v10" stroke="#fff" stroke-width="3"/></svg>`
const ATTACK = `<!DOCTYPE svg [<!ENTITY a SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><script>alert(1)</script><text y="9">&a;</text></svg>`

it('imports a logo, uses it, and refuses an attack', async () => {
  const place = await newPlace('import')
  const page = await place.open()
  await newProject(page, 'Online store')

  await page.keys([Key.Ctrl, 'k'])
  const search = page.$('[placeholder="Search or run"]')
  await search.waitForDisplayed()
  await search.setValue('Import images')
  await page.keys('Enter')
  await page.$('[aria-label="Image files"]').waitForExist()
  // the window of the system cannot be used here: the files arrive as if it had been
  await page.execute(
    (logo: string, attack: string) => {
      const input = document.querySelector<HTMLInputElement>('[aria-label="Image files"]')
      const chosen = new DataTransfer()
      chosen.items.add(new File([logo], 'acme.svg'))
      chosen.items.add(new File([attack], 'attack.svg'))
      if (input) input.files = chosen.files
      input?.dispatchEvent(new Event('change', { bubbles: true }))
    },
    LOGO,
    ATTACK,
  )
  await page.$('p*=1 added to this project').waitForExist()
  expect(await page.$('//li[contains(., "attack.svg")]').getText()).toMatch(/entities/)
  await page.keys('Escape')
  await page.keys('Escape')
  await page.$('[role=dialog]').waitForExist({ reverse: true })

  await add(page, 'Acme')
  await expectPicture(page, await exportPng(page, place), 'import.png')
})
