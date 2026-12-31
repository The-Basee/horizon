import { mockIPC } from '@tauri-apps/api/mocks'
import { expect, it } from 'vitest'
import { loadIcons, reloadAssets, useAssetStore } from './asset-store'

/** A kit that has every icon but `missing`. `asked` holds the keys of each call. */
function fakeKit() {
  const kit = { asked: [] as string[][], isBroken: false }
  mockIPC((_, args) => {
    const { keys } = args as { keys: string[] }
    kit.asked.push(keys)
    if (kit.isBroken) throw new Error('kit.db cannot be read')
    return keys
      .filter((key) => key !== 'missing')
      .map((key) => ({ key, light: `data:image/svg+xml,${key}`, background: 'none' }))
  })
  return kit
}

const withIcons = (...icons: (string | null)[]) => ({
  components: icons.map((icon, index) => ({ id: `${index}`, name: 'X', icon })),
})

it('asks for an icon once, also when it is missing or already on its way', async () => {
  const kit = fakeKit()

  await Promise.all([
    loadIcons({
      ...withIcons('go', 'go', null, 'missing'),
      groups: [{ id: 'g', name: 'G', icon: 'aws' }],
    }),
    loadIcons(withIcons('go')),
  ])
  await loadIcons(withIcons('go', 'missing', 'redis'))

  expect(kit.asked).toEqual([['go', 'missing', 'aws'], ['redis']])
  expect(Object.keys(useAssetStore.getState().assets)).toEqual(['go', 'aws', 'redis'])
})

it('asks again after the kit could not be read', async () => {
  const kit = fakeKit()
  kit.isBroken = true
  await loadIcons(withIcons('kafka'))
  expect(useAssetStore.getState().assets).not.toHaveProperty('kafka')

  kit.isBroken = false
  await loadIcons(withIcons('kafka'))

  expect(useAssetStore.getState().assets).toHaveProperty('kafka')
})

it('knows what is not on this computer, until an import brings it', async () => {
  const kit = { icons: [] as string[] }
  mockIPC(() => kit.icons.map((key) => ({ key, light: key, background: 'none' })))
  const missing = () =>
    useAssetStore.getState().missing.filter((key) => String(key).startsWith('gcp:'))
  await loadIcons(withIcons('gcp:run', 'gcp:gke'))
  expect(missing()).toEqual(['gcp:run', 'gcp:gke'])

  kit.icons = ['gcp:gke']
  await reloadAssets('gcp:')

  expect(missing()).toEqual(['gcp:run'])
})
