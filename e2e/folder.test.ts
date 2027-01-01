import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { newPlace, until } from './lib/app.ts'
import { add, item, newProject, press } from './lib/hands.ts'

it('follows the files of a linked folder, and keeps both sides of a conflict', async () => {
  const code = mkdtempSync(join(tmpdir(), 'horizon-code-'))
  onTestFinished(() => {
    for (const folder of [code, `${code}-away`]) rmSync(folder, { recursive: true, force: true })
  })
  const git = (...args: string[]) => execFileSync('git', args, { cwd: code, encoding: 'utf8' })
  git('init', '-q')
  const file = join(code, 'horizon/diagram.json')
  const read = () => (existsSync(file) ? readFileSync(file, 'utf8') : '')
  const place = await newPlace('folder', { HORIZON_PICKED_FOLDER: code })
  const page = await place.open()

  await newProject(page, 'Online store')
  await add(page, 'Redis')
  await press(page, 'Link to a folder')
  // the file of the diagram and its picture, and nothing else
  const changed = (state: string) =>
    ['json', 'svg'].map((end) => `${state} horizon/diagram.${end}`).join('\n')
  const status = () => git('status', '--porcelain', '-uall').trim()
  await until('the diagram is in the folder', () => read().includes('"Redis"'))
  await until('its picture too', () => status() === changed('??'))
  git('add', '.')

  // somebody changes the file
  writeFileSync(file, read().replace('"Redis"', '"Sessions"'))
  await item(page, 'Sessions').waitForExist()
  await until('the picture follows', () => status() === changed('AM'))

  // the folder is away while both sides change
  renameSync(code, `${code}-away`)
  await page.$('p*=is not there').waitForExist()
  await add(page, 'Go')
  const away = join(`${code}-away`, 'horizon/diagram.json')
  writeFileSync(away, readFileSync(away, 'utf8').replace('"Sessions"', '"Baskets"'))
  renameSync(`${code}-away`, code)
  await page.$('//*[contains(text(), "changed here and in the folder")]').waitForExist()
  expect(read()).toContain('"Baskets"')

  await press(page, 'Keep mine')
  await until('the file is ours', () => read().includes('"Go"') && read().includes('"Sessions"'))
})
