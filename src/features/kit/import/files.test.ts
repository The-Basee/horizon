import { expect, it } from 'vitest'
import { bytesOf, droppedFiles, pairFiles, pastedFiles } from './files'

const file = (name: string) => new File(['x'], name)
const names = (files: File[]) => files.map(({ name }) => name)

function folder(name: string, children: object[]) {
  // the browser answers in several parts
  const parts = [children.slice(0, 2), children.slice(2), []]
  const createReader = () => ({
    readEntries: (tell: (part: object[]) => void) => tell(parts.shift() ?? []),
  })
  return { name, isDirectory: true, isFile: false, createReader }
}
const entry = (name: string) => ({
  name,
  isDirectory: false,
  isFile: true,
  file: (tell: (file: File) => void) => tell(file(name)),
})
const drop = (files: File[], entries: object[]) =>
  ({ files, items: entries.map((entry) => ({ webkitGetAsEntry: () => entry })) }) as never

it('takes the images of a folder, without its subfolders', async () => {
  const icons = folder('icons', [entry('a.svg'), entry('b.txt'), folder('old', []), entry('c.PNG')])

  const found = await droppedFiles(drop([file('d.svg'), file('icons')], [entry('d.svg'), icons]))

  expect(names(found)).toEqual(['d.svg', 'a.svg', 'c.PNG'])
})

it('keeps every file that is dropped by itself, so that a wrong one is reported', async () => {
  expect(names(await droppedFiles(drop([file('a.txt')], [entry('a.txt')])))).toEqual(['a.txt'])
})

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
