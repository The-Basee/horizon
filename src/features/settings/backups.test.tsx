import { mockIPC } from '@tauri-apps/api/mocks'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { Backup } from '@/ipc'
import { Backups } from './backups'

const backup = (name: string, problem: string | null = null): Backup => ({
  name,
  created_at: Date.now(),
  projects: 3,
  problem,
})

function open(...found: Backup[]) {
  const backups = [...found]
  const restored: string[] = []
  const refused: { with?: string } = {}
  mockIPC((command, args) => {
    if (command === 'list_backups') return [...backups]
    if (refused.with) throw { code: 'DAMAGED', message: refused.with, problems: [] }
    if (command === 'back_up') {
      backups.unshift(backup('new'))
      return backups[0]
    }
    if (command === 'restore_backup') restored.push((args as { name: string }).name)
    return null
  })
  const onRestored = vi.fn()
  render(<Backups onClose={() => {}} onRestored={onRestored} />)
  return { restored, refused, onRestored }
}

const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))

it('makes a backup, says where it is and lists it', async () => {
  open()
  expect(screen.getByRole('button', { name: 'Back up now' })).toHaveFocus()

  await click('Back up now')

  expect(await screen.findByText('Saved in your Downloads folder: new')).toBeInTheDocument()
  expect(await screen.findByRole('button', { name: 'Restore new' })).toBeEnabled()
})

it('asks before it replaces everything', async () => {
  const { restored, onRestored } = open(backup('old'))

  await click('Restore old')
  expect(screen.getByText(/3 projects/)).toHaveTextContent('Everything in Horizon will be replaced')
  await click('Cancel')
  expect(restored).toEqual([])

  await click('Restore old')
  await click('Replace everything')
  await waitFor(() => expect(onRestored).toHaveBeenCalledOnce())
  expect(restored).toEqual(['old'])
})

it('shows why a backup cannot be restored', async () => {
  const { refused, onRestored } = open(backup('cut', 'this file is damaged'), backup('old'))

  expect(await screen.findByRole('button', { name: 'Restore cut' })).toBeDisabled()
  expect(screen.getByText('this file is damaged')).toBeInTheDocument()

  refused.with = 'nothing was changed'
  await click('Restore old')
  await click('Replace everything')
  expect(await screen.findByRole('alert')).toHaveTextContent('nothing was changed')
  expect(onRestored).not.toHaveBeenCalled()
})
