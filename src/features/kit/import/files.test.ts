import { expect, it, vi } from 'vitest'
import { bytesOf, pairFiles, pastedFiles } from './files'

const file = (name: string) => new File(['x'], name)
const names = (files: File[]) => files.map(({ name }) => name)

it('puts a dark file with the light one of the same name', () => {
  const files = [
    'Logo.svg',
    'logo-DARK.svg',
    'a.png',
    'a_dark.png',
    'b.svg',
    'b-white.svg',
    'c-dark.svg',
    'd.svg',
    'd-dark.png',
  ]

  const pairs = pairFiles(files.map(file)).map(({ file, dark }) => [file.name, dark?.name])

  expect(pairs).toEqual([
    ['Logo.svg', 'logo-DARK.svg'],
    ['a.png', 'a_dark.png'],
    ['b.svg', 'b-white.svg'],
    ['c-dark.svg', undefined],
    ['d.svg', undefined],
    ['d-dark.png', undefined],
  ])
})

it('reads the image that a paste does not have, as on Linux', async () => {
  const empty = { files: [], types: [] } as never
  const read = vi.fn(async () => [
    { types: ['text/html'] },
    { types: ['image/png'], getType: async () => new Blob(['x']) },
  ])
  vi.stubGlobal('navigator', { clipboard: { read } })

  expect(names((await pastedFiles(empty)) ?? [])).toEqual(['Pasted image.png'])
  read.mockRejectedValue(new Error('refused'))
  expect(await pastedFiles(empty)).toEqual([])
  vi.unstubAllGlobals()
})

it('reads a pasted image or SVG text, and leaves another text alone', async () => {
  const paste = async (files: File[], text: string) => {
    const pasted = await pastedFiles({ files, types: ['x'], getData: () => text } as never)
    return pasted && names(pasted)
  }

  expect(await paste([file('image.png')], '')).toEqual(['image.png'])
  expect(await paste([], '\n<svg viewBox="0 0 1 1"/>')).toEqual(['Pasted image.svg'])
  expect(await paste([], 'a <svg/>')).toBeNull()
  expect(pastedFiles(null)).toBeNull()
})

it('reads one byte more than the limit of a large file, and no more', async () => {
  const large = new File([new Uint8Array(6 * 1024 * 1024)], 'large.png')

  expect(await bytesOf(large)).toHaveLength(5 * 1024 * 1024 + 1)
})
