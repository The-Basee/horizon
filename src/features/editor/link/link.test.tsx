import { mockIPC } from '@tauri-apps/api/mocks'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import type { FileProblem, FolderState } from '@/ipc'
import { openFolderOf } from '@/stores/folder-store'
import { FolderButton } from './folder-button'
import { FolderProblems } from './folder-problems'

const PROJECT = {
  id: 'p',
  diagram_id: 'd',
  name: 'Shop',
  folder: '/home/me/shop',
  updated_at: 0,
  components: 0,
}

/** Shows the problems of a folder. Answering one of them clears them all. */
function show(problems: FileProblem[], is_missing = false) {
  const calls: [string, unknown][] = []
  let folder: FolderState = { folder: PROJECT.folder, is_missing, problems }
  mockIPC(
    (command, args) => {
      calls.push([command, args])
      if (command === 'resolve_file') folder = { ...folder, problems: [] }
      if (command === 'sync_folder') return folder
      if (command === 'list_projects' || command === 'list_trash') return []
    },
    { shouldMockEvents: true },
  )
  openFolderOf(PROJECT.id)
  render(<FolderProblems projectId={PROJECT.id} />)
  return calls
}

it.each([
  ['Keep mine', 'mine'],
  ['Use the file', 'file'],
])('asks which version to keep: %s', async (button, keep) => {
  const calls = show([{ path: 'arch.md', state: 'conflict', message: '' }])

  await userEvent.click(await screen.findByRole('button', { name: button }))

  expect(calls).toContainEqual(['resolve_file', { projectId: 'p', path: 'arch.md', keep }])
  await waitFor(() => expect(screen.queryByText(/arch.md/)).toBeNull())
})

it('says why a file is left as it is, without a choice', async () => {
  show([{ path: 'arch.md', state: 'invalid', message: 'git left two versions in it, at line 4' }])

  expect(await screen.findByText(/at line 4. Horizon will not overwrite it/)).toBeVisible()
  expect(screen.queryByRole('button')).toBeNull()
})

it('says that the folder is not there', async () => {
  show([], true)

  expect(await screen.findByText(/The project still works/)).toBeVisible()
})

it('unlinks from the menu of the folder', async () => {
  const calls = show([])
  render(<FolderButton project={PROJECT} />)

  await userEvent.click(screen.getByRole('button', { name: 'shop' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Unlink, keep the files' }))

  expect(calls).toContainEqual(['unlink_folder', { projectId: 'p' }])
})
