import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import type { Choices, Diagram, Mark } from '@/ipc'
import { useAssetStore } from '@/stores/asset-store'
import { useDrawingStore } from '@/stores/drawing-store'
import { lineUp } from '@/test/fake-layout'
import { Export } from './export'

const diagram: Diagram = {
  title: 'Shop',
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', icon: 'aws:api-gateway' },
  ],
  connections: [{ id: 'https', from: 'web', to: 'api' }],
}
const note: Mark = {
  id: 'note',
  color: 'slate',
  shape: { type: 'text', at: { x: 0, y: 200 }, text: 'By hand' },
}
const picture = { diagram, geometry: lineUp(diagram, 1) }

type Sent = { svg: string; format?: string; scale: number }
let rust: { saved: Choices; sent: [string, Sent][]; error: unknown }

beforeEach(() => {
  rust = { saved: { format: 'png', size: 2, has_sky: true }, sent: [], error: null }
  useDrawingStore.setState({ status: 'ready', marks: [note] })
  useAssetStore.setState(useAssetStore.getInitialState(), true)
  mockIPC((command, args) => {
    if (command === 'export_choices') return rust.saved
    if (command === 'save_export_choices') rust.saved = (args as { choices: Choices }).choices
    if (command !== 'export_diagram' && command !== 'copy_picture') {
      if (command === 'show_in_folder') rust.sent.push([command, args as Sent])
      return null
    }
    if (rust.error) throw rust.error
    rust.sent.push([command, args as Sent])
    return command === 'copy_picture' ? [] : { name: 'shop.pdf', missing: ['字'], page_scale: 1 }
  })
})

const show = (chosen: string[] = [], isCurrent = true) =>
  render(<Export picture={picture} isCurrent={isCurrent} chosen={chosen} />)
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const pick = (name: string) => userEvent.click(screen.getByRole('radio', { name }))
const copyKeys = () =>
  fireEvent.keyDown(document.body, { key: 'C', code: 'KeyC', ctrlKey: true, shiftKey: true })

it('saves what was chosen, says its name and shows its folder', async () => {
  show()
  await press('Export')
  await pick('PDF')
  await pick('None')
  await press('Export PDF')

  expect(await screen.findByText(/Saved as shop.pdf.*empty box: 字/)).toBeVisible()
  const [command, { svg, format }] = rust.sent[0] ?? ['', { svg: '', format: '' }]
  expect([command, format]).toEqual(['export_diagram', 'pdf'])
  // the drawing is in it, and the sky is not
  expect(svg).toContain('By hand')
  expect(svg).not.toContain('sky-colors')

  await press('Show in folder')
  await waitFor(() => expect(rust.sent[1]).toEqual(['show_in_folder', { name: 'shop.pdf' }]))
})

it('remembers_choices, and starts from them', async () => {
  const { unmount } = show()
  await press('Export')
  await pick('SVG')
  await pick('3×')
  unmount()
  expect(rust.saved).toEqual({ format: 'svg', size: 3, has_sky: true })

  show()
  await press('Export')

  expect(await screen.findByRole('button', { name: 'Export SVG' })).toBeVisible()
  expect(screen.getByRole('radio', { name: '3×' })).toBeChecked()
})

it('copies everything at 2× with the keyboard, in one step', async () => {
  rust.saved = { format: 'pdf', size: 3, has_sky: true }
  show(['web'])
  copyKeys()

  expect(await screen.findByText('Image copied.')).toBeVisible()
  const [command, { svg, scale }] = rust.sent[0] ?? ['', { svg: '', scale: 0 }]
  expect([command, scale]).toEqual(['copy_picture', 2])
  expect(svg).toContain('REST API')
  expect(svg).toContain('sky-colors')
})

it('exports the selection only, and says what is left out', async () => {
  show(['web'])
  await press('Export')
  await pick('Selection')

  expect(screen.getByText(/1 connection leaves the selection/)).toBeVisible()
  // a card and its margins, at 2×
  expect(screen.getByText('496 × 248 pixels')).toBeVisible()
  await press('Copy as image')

  await waitFor(() => expect(rust.sent).toHaveLength(1))
  const svg = rust.sent[0]?.[1].svg
  expect(svg).toContain('Web app')
  expect(svg).not.toContain('REST API')
  expect(svg).not.toContain('By hand')
})

it('has no selection to export when nothing is selected', async () => {
  show()
  await press('Export')

  expect(screen.getByRole('radio', { name: 'Selection' })).toBeDisabled()
})

it('says why a picture is too large, and lets another size be chosen', async () => {
  const message = 'the picture is too large at this size: use 1.5× or less, or SVG'
  rust.error = { code: 'TOO_LARGE', message, problems: [] }
  show()
  await press('Export')
  await press('Export PNG')

  expect(await screen.findByText(/^The picture is too large.*1.5×/)).toBeVisible()
  await pick('1×')
  expect(screen.queryByText(/too large/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Export PNG' })).toBeEnabled()
})

it('waits for the layout', async () => {
  show([], false)
  copyKeys()
  expect(await screen.findByText(/do not have their place yet/)).toBeVisible()

  await press('Export')
  expect(screen.getByRole('button', { name: 'Export PNG' })).toBeDisabled()
  expect(rust.sent).toEqual([])
})

it('names what has no icon before the file is saved, and still saves it', async () => {
  useAssetStore.setState({ missing: ['aws:api-gateway'] })
  show(['web'])
  await press('Export')

  const warning = '1 icon is missing: \u2068REST API\u2069.'
  expect(screen.getByText(warning)).toBeVisible()
  expect(screen.getByRole('dialog')).toHaveAccessibleDescription(expect.stringContaining(warning))
  copyKeys()
  expect(await screen.findByText('Image copied.')).toBeVisible()
  await pick('Selection')
  expect(screen.queryByText(warning)).toBeNull()

  await pick('Everything')
  await press('Export PNG')
  expect(await screen.findByText(/^Saved as shop.pdf/)).toBeVisible()
  expect(rust.sent).toHaveLength(2)
})

it('says that an icon is missing after a copy with the keyboard', async () => {
  useAssetStore.setState({ missing: ['aws:api-gateway'] })
  show()
  copyKeys()

  expect(
    await screen.findByText(/^Image copied. 1 icon is missing: \u2068REST API\u2069./),
  ).toBeVisible()
})

it('says nothing about an icon that is there, or that is still loading', async () => {
  useAssetStore.setState({ missing: ['aws:of-another-project'] })
  show()
  copyKeys()
  expect(await screen.findByText('Image copied.')).toBeVisible()

  await press('Export')
  expect(screen.queryByText(/missing/)).toBeNull()
})
