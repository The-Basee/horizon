import { mockIPC } from '@tauri-apps/api/mocks'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { events } from '@/ipc'
import { CloudDialog } from './cloud-dialog'

let calls: [string, unknown][]
let answer: (value: unknown) => void
let refuse: (error: unknown) => void
let icons: number

beforeEach(() => {
  calls = []
  icons = 0
  mockIPC(
    (command, args) => {
      calls.push([command, args])
      if (command === 'list_clouds') {
        const page = 'https://aws.amazon.com/architecture/icons/'
        return [{ id: 'aws', name: 'AWS', page, terms: 'Only for diagrams.', icons }]
      }
      if (command !== 'import_cloud') return null
      return new Promise((resolve, reject) => {
        answer = resolve
        refuse = reject
      })
    },
    { shouldMockEvents: true },
  )
})

const open = async () => {
  const onClose = vi.fn()
  render(<CloudDialog projectId={null} onClose={onClose} />)
  return { onClose, row: within(await screen.findByRole('listitem')) }
}
const choose = () => userEvent.click(screen.getByRole('button', { name: 'Choose the ZIP of AWS' }))

it('shows the terms and the official page before the import', async () => {
  const { row } = await open()

  expect(row.getByText('Only for diagrams.')).toBeInTheDocument()
  expect(row.getByText('Not added yet')).toBeInTheDocument()
  await userEvent.click(row.getByRole('button', { name: 'Open the page of AWS' }))
  expect(calls).toContainEqual([
    'open_link',
    { address: 'https://aws.amazon.com/architecture/icons/' },
  ])
})

it('says how far the import is, can stop it, and says what was added', async () => {
  const { onClose, row } = await open()
  await choose()
  expect(row.getByRole('button', { name: 'Choose the ZIP of AWS' })).toBeDisabled()
  await waitFor(async () => {
    await act(() => events.importProgress.emit({ done: 2, total: 300 }))
    expect(screen.getByRole('status')).toHaveTextContent('Adding 3 of 300')
  })

  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(calls.map(([command]) => command)).toContain('stop_import')
  await userEvent.keyboard('{Escape}')
  expect(onClose).not.toHaveBeenCalled()

  icons = 299
  await act(async () => answer({ icons: 299, refused: [{ name: 'a.svg', reason: 'too large' }] }))
  expect(await screen.findByText('299 icons of AWS added')).toBeInTheDocument()
  expect(screen.getByText('a.svg: too large')).toBeInTheDocument()
  expect(await row.findByText('299 icons')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
})

it('says why a ZIP was refused', async () => {
  await open()
  await choose()
  await waitFor(() => expect(calls.map(([command]) => command)).toContain('import_cloud'))

  await act(async () =>
    refuse({ code: 'IMAGE_REFUSED', message: 'this does not look like the AWS icon pack' }),
  )

  expect(await screen.findByText(/Nothing was added: this does not look like/)).toBeInTheDocument()
})
