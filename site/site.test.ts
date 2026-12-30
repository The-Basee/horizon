import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { showDownloads, systemOf } from './download'

const REPOSITORY = 'https://github.com/The-Basee/horizon'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
const release = {
  html_url: `${REPOSITORY}/releases/tag/v1`,
  assets: ['Horizon.dmg', 'Horizon.msi', 'Horizon.exe', 'Horizon.deb', 'Horizon.AppImage'].map(
    (name) => ({ name, browser_download_url: `https://files/${name}` }),
  ),
}
const page = () =>
  new DOMParser().parseFromString(readFileSync('site/index.html', 'utf8'), 'text/html')
const links = (root: ParentNode, wanted: string) =>
  [...root.querySelectorAll<HTMLAnchorElement>(`a[data-download="${wanted}"]`)].map((a) => a.href)

it.each([
  [MAC, 0, 'macos'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, 'windows'],
  ['Mozilla/5.0 (X11; Linux x86_64)', 0, 'linux'],
  [MAC, 5, undefined],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', 5, undefined],
  ['Mozilla/5.0 (Linux; Android 16) Mobile', 5, undefined],
  ['Mozilla/5.0 (X11; CrOS x86_64)', 0, undefined],
])('download_picks_the_system: %s with %i touch points', (userAgent, touchPoints, system) => {
  expect(systemOf(userAgent, touchPoints)).toBe(system)
})

it('proposes the file of the system, and lists the others', () => {
  const site = page()

  showDownloads(site, release, 'linux')

  expect(new Set(links(site, ''))).toEqual(new Set(['https://files/Horizon.AppImage']))
  expect(new Set(links(site, 'macos'))).toEqual(new Set(['https://files/Horizon.dmg']))
  expect(new Set(links(site, 'windows'))).toEqual(new Set(['https://files/Horizon.exe']))
})

it('goes to the page of the release when the system is unknown or has no file', () => {
  const site = page()

  showDownloads(site, { ...release, assets: [] }, undefined)

  expect(new Set([...links(site, ''), ...links(site, 'macos')])).toEqual(new Set([release.html_url]))
})

it('goes to the repository before a release, and without JavaScript', () => {
  expect(new Set(links(page(), ''))).toEqual(new Set([REPOSITORY]))
})

it('has no link to a section that does not exist', () => {
  const site = page()
  const sections = [...site.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href'))

  expect(sections).toContain('#app')
  for (const section of sections) expect(site.querySelector(section ?? ''), `${section}`).not.toBeNull()
})
