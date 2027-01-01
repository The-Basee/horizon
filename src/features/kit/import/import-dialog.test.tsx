import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import type { ProjectImage, ZipReport } from '@/ipc'
import { dropFiles } from '@/test/drag-files'
import { ImportDialog, openImport, useImportStore } from '..'

/** The Rust side: it refuses what is not an image, and knows a file by its name. */
let rust: { images: ProjectImage[]; calls: [string, unknown][]; zip: ZipReport | null }

beforeEach(() => {
  useImportStore.setState(useImportStore.getInitialState(), true)
  rust = { images: [], calls: [], zip: null }
  mockIPC(
    (command, args) => {
      rust.calls.push([command, args])
      const { key, fileName, name, aliases, data } = args as {
        key: string
        fileName: string
        name: string
        aliases: string[]
        data: number[] | null
      }
      const image = rust.images.find((image) => image.key === key)
      switch (command) {
        case 'list_images':
          return structuredClone(rust.images)
        case 'import_zip':
          return rust.zip
        case 'get_assets':
          return []
        case 'import_asset': {
          if (/bad/.test(fileName)) throw { code: 'IMAGE_REFUSED', message: 'it is not an image' }
          const found = rust.images.find((image) => image.key === `project:${fileName}`)
          const added = { key: `project:${fileName}`, name: fileName, aliases: [], has_dark: false }
          if (!found) rust.images.unshift({ ...added, used_by: [] })
          return { ...added, has_other_font: false, was_there: Boolean(found) }
        }
        case 'rename_image':
          return Object.assign(image ?? {}, { name, aliases }) && null
        case 'set_dark_version':
          return Object.assign(image ?? {}, { has_dark: data !== null }) && null
        case 'delete_image':
          rust.images = rust.images.filter((other) => other !== image)
          return null
        case 'read_dropped':
          return [60, 97]
      }
    },
    { shouldMockEvents: true },
  )
})

function open() {
  render(<ImportDialog />)
  openImport('p1')
}
const picture = (name: string) => new File(['<svg/>'], name)
const choose = async (...names: string[]) =>
  userEvent.upload(await screen.findByLabelText('Image files'), names.map(picture))
const called = (name: string) => rust.calls.filter(([command]) => command === name)
const button = (name: string) => screen.getByRole('button', { name })

it('adds the good files and says why the others were refused', async () => {
  open()

  await choose(...Array.from({ length: 8 }, (_, n) => `${n}.svg`), 'bad1.svg', 'bad2.svg')

  expect(await screen.findByText('8 added to this project')).toBeInTheDocument()
  expect(screen.getByText('2 could not be added')).toBeInTheDocument()
  expect(screen.getByText('bad1.svg: it is not an image')).toBeInTheDocument()
  expect(screen.getByText('bad2.svg: it is not an image')).toBeInTheDocument()
  const list = await screen.findByRole('list', { name: 'Images' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(8)
})

it('gives the names of one new image, and says when it was there', async () => {
  open()
  await choose('logo.svg')

  const name = await screen.findByRole('textbox', { name: 'Name' })
  expect(name).toHaveFocus()
  await userEvent.keyboard('Acme')
  await userEvent.type(screen.getByRole('textbox', { name: /^Other names/ }), 'shop, , store')
  await userEvent.click(button('Save'))

  expect(await screen.findByText('Acme')).toBeInTheDocument()
  expect(called('rename_image')[0]?.[1]).toMatchObject({ aliases: ['shop', ' store'] })

  await choose('logo.svg')
  expect(await screen.findByText('logo.svg: already in this project')).toBeInTheDocument()
})

it('adds a light and a dark file as one image', async () => {
  open()
  await choose('logo.svg', 'logo-dark.svg')

  expect(await screen.findByText('1 added to this project')).toBeInTheDocument()
  expect(await screen.findByText('Has a version for dark diagrams')).toBeInTheDocument()
  await userEvent.click(button('Remove'))
  expect(await screen.findByText('The same on light and dark diagrams')).toBeInTheDocument()
})

it('adds what is dropped or pasted, but not a text pasted in a field', async () => {
  open()
  const area = await screen.findByRole('region', { name: 'Add images' })
  await dropFiles(document.body, 'outside.svg')
  await dropFiles(area, 'a.svg')
  const name = await screen.findByRole('textbox', { name: 'Name' })

  expect(called('import_asset')[0]?.[1]).toMatchObject({ fileName: 'a.svg', data: [60, 97] })

  const clipboardData = { files: [], types: ['text/plain'], getData: () => ' <svg xmlns="x"/>' }
  fireEvent.paste(name, { clipboardData })
  expect(called('import_asset')).toHaveLength(1)
  await userEvent.click(button('Cancel'))
  fireEvent.paste(document.body, { clipboardData })

  await waitFor(() => expect(called('import_asset')).toHaveLength(2))
  expect(called('import_asset')[1]?.[1]).toMatchObject({ fileName: 'Pasted image.svg' })
})

it('says where an image is used before it goes', async () => {
  const image = { key: 'project:a', name: 'Acme', aliases: [], has_dark: false }
  rust.images = [{ ...image, used_by: ['Shop', 'Server'] }]
  open()

  await userEvent.click(await screen.findByRole('button', { name: 'Delete Acme' }))
  expect(screen.getByText('Used by 2 items. They will get a generic icon.')).toBeInTheDocument()
  expect(button('Cancel')).toHaveFocus()
  await userEvent.click(button('Delete'))

  expect(await screen.findByText('This project has no image yet.')).toBeInTheDocument()
})

// 201 imports are slow on a busy computer
it('asks before it adds a large folder', { timeout: 20_000 }, async () => {
  open()
  await choose(...Array.from({ length: 201 }, (_, n) => `${n}.svg`))
  expect(await screen.findByRole('alert')).toHaveTextContent('There are 201 images')
  expect(called('import_asset')).toHaveLength(0)

  await userEvent.click(button('Add 201 images'))

  expect(
    await screen.findByText('201 added to this project', {}, { timeout: 15_000 }),
  ).toBeInTheDocument()
})

it('adds a ZIP that is dropped or chosen, and says nothing when no ZIP was chosen', async () => {
  open()
  const area = await screen.findByRole('region', { name: 'Add images' })
  const zips = () =>
    rust.calls.flatMap(([command, args]) => (command === 'import_zip' ? [args] : []))

  await userEvent.click(screen.getByRole('button', { name: 'Choose a ZIP' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Choose a ZIP' })).toBeEnabled())
  expect(zips()).toEqual([{ projectId: 'p1', droppedId: null }])
  expect(screen.getByRole('status')).toBeEmptyDOMElement()

  rust.zip = { added: 5, already: 2, refused: [{ name: 'a/b.png', reason: 'not an image' }] }
  await dropFiles(area, 'Icons.ZIP')
  expect(await screen.findByText('5 added to this project')).toBeInTheDocument()
  expect(screen.getByText('a/b.png: not an image')).toBeInTheDocument()
  expect(screen.getByText('2 images: already in this project')).toBeInTheDocument()
  expect(zips()[1]).toEqual({ projectId: 'p1', droppedId: 0 })
})
