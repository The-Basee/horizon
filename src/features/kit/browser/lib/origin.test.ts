import { expect, it } from 'vitest'
import { licenceName, sourceName } from './origin'

it.each([
  ['npm:simple-icons@16.42.0#go', 'Simple Icons'],
  ['npm:@iconify-json/logos@1.2.21#nats-icon', 'Logos'],
  ['https://github.com/The-Basee/horizon', 'github.com'],
  ['logo.svg', 'logo.svg'],
  [null, 'Added by you'],
])('the source %s is shown as %s', (source, name) => {
  expect(sourceName(source)).toBe(name)
})

it.each([
  ['CC0-1.0', 'CC0 1.0'],
  ['CC-BY-SA-4.0', 'CC BY-SA 4.0'],
  ['BSD-3-Clause', 'BSD-3-Clause'],
  ['MIT', 'MIT'],
  ['custom', 'Terms of its owner'],
])('the licence %s is shown as %s', (licence, name) => {
  expect(licenceName(licence)).toBe(name)
})
