import { expect, it } from 'vitest'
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

it('reads a pasted image or SVG text, and leaves another text alone', () => {
  const paste = (files: File[], text: string) =>
    names(pastedFiles({ files, getData: () => text } as never))

  expect(paste([file('image.png')], '')).toEqual(['image.png'])
  expect(paste([], '\n<svg viewBox="0 0 1 1"/>')).toEqual(['Pasted image.svg'])
  expect(paste([], 'a <svg/>')).toEqual([])
  expect(pastedFiles(null)).toEqual([])
})

it('reads one byte more than the limit of a large file, and no more', async () => {
  const large = new File([new Uint8Array(6 * 1024 * 1024)], 'large.png')

  expect(await bytesOf(large)).toHaveLength(5 * 1024 * 1024 + 1)
})
