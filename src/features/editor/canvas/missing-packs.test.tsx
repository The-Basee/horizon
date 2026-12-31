import { mockIPC } from '@tauri-apps/api/mocks'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Diagram } from '@/ipc'
import { loadIcons } from '@/stores/asset-store'
import { MissingPacks } from './missing-packs'

/** The keys that are on this computer. */
let here: string[]

beforeEach(() => {
  here = []
  mockIPC(
    (command, args) => {
      if (command === 'get_assets') {
        const { keys } = args as { keys: string[] }
        return keys
          .filter((key) => here.includes(key))
          .map((key) => ({ key, light: 'data:image/svg+xml,x', background: 'none' }))
      }
      if (command === 'list_clouds') {
        return [{ id: 'aws', name: 'AWS', page: 'https://a.com', terms: 'Terms.', icons: 0 }]
      }
      if (command !== 'import_cloud') return null
      here = ['aws:lambda']
      return { icons: 302, refused: [] }
    },
    { shouldMockEvents: true },
  )
})

const using = (...icons: string[]): Diagram => ({
  components: icons.map((icon, index) => ({ id: `${index}`, name: 'X', icon })),
})

async function open(diagram: Diagram) {
  await loadIcons(diagram)
  const onDone = vi.fn()
  render(<MissingPacks projectId="p" diagram={diagram} onDone={onDone} />)
  return onDone
}

it('says which pack is missing, imports it, and leaves when the icons are there', async () => {
  const onDone = await open(using('aws:lambda', 'aws:lambda'))
  expect(screen.getByText('1 icon of AWS is missing')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Import the official pack' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Choose the ZIP of AWS' }))

  expect(await screen.findByText('302 icons of AWS added')).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByText('1 icon of AWS is missing')).toBeNull())
  expect(onDone).not.toHaveBeenCalled()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(onDone).toHaveBeenCalledOnce()
})

it('counts the icons of several clouds, also of a group', async () => {
  await open({ ...using('aws:s3', 'azure:aks'), groups: [{ id: 'g', name: 'G', icon: 'gcp:gke' }] })

  expect(screen.getByText('3 icons of AWS, Azure, and Google Cloud are missing')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Import the official packs' })).toBeVisible()
})

it('says nothing for an icon that is there, or that no cloud has', async () => {
  here = ['aws:ec2']
  await open(using('aws:ec2', 'an-old-logo'))

  expect(screen.queryByRole('button')).toBeNull()
})

it('is closed for these icons, and comes back for another one', async () => {
  const onDone = await open(using('aws:sqs'))
  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByText(/missing/)).toBeNull()
  expect(onDone).toHaveBeenCalledOnce()

  await open(using('aws:sqs', 'aws:sns'))

  expect(screen.getByText('2 icons of AWS are missing')).toBeVisible()
})
