import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { useProjectStore } from '@/stores/project-store'
import { fakeProjects } from '@/test/fake-projects'
import { Home } from './home'
import { Trash } from './trash'

async function show(...names: string[]) {
  const rust = fakeProjects(...names)
  const onOpen = vi.fn()
  const onNew = vi.fn()
  await useProjectStore.getState().load()
  render(<Home onOpenFolder={() => {}} onOpen={onOpen} onNew={onNew} />)
  return { ...rust, onOpen, onNew }
}

const cards = () =>
  within(screen.getByRole('list', { name: /projects/i }))
    .getAllByRole('button', { name: /^Open / })
    .map((card) => card.getAttribute('aria-label')?.replace('Open ', ''))

async function choose(project: string, action: string) {
  await userEvent.click(screen.getByRole('button', { name: `Actions for ${project}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: action }))
}

it('shows the latest project with its changes, then the others', async () => {
  const { onOpen } = await show('payments', 'store', 'events')

  const latest = within(screen.getByRole('region', { name: 'Latest project' }))
  expect(latest.getByRole('heading', { name: 'payments' })).toBeInTheDocument()
  expect(await latest.findByText('Connected Worker to Stripe')).toBeInTheDocument()
  expect(latest.getByText('Claude Code,')).toBeInTheDocument()
  expect(await latest.findByText('REST API')).toBeInTheDocument()
  // the icon of the kit, once
  await waitFor(() =>
    expect(document.querySelectorAll('img[src="data:image/svg+xml,go"]')).toHaveLength(1),
  )
  expect(cards()).toEqual(['store', 'events'])

  await userEvent.click(latest.getByRole('button', { name: 'Open project' }))
  expect(onOpen).toHaveBeenCalledOnce()
})

it('says what to do when there is no project', async () => {
  const { onNew } = await show()

  expect(screen.getByText('No projects yet')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'New project' }))
  expect(onNew).toHaveBeenCalledOnce()
})

it('starts from a template', async () => {
  const { onNew } = await show('payments')

  await userEvent.click(screen.getByRole('button', { name: 'Event driven' }))

  expect(onNew).toHaveBeenCalledExactlyOnceWith('event_driven', 'Event driven')
})

it('renames in place', async () => {
  await show('payments', 'store')

  await choose('store', 'Rename')
  const field = await screen.findByRole('textbox', { name: 'Project name' })
  expect(field).toHaveFocus()
  await userEvent.keyboard('shop{Enter}')

  expect(await screen.findByRole('button', { name: 'Open shop' })).toBeInTheDocument()
})

it('renames the latest project too', async () => {
  await show('payments')

  await choose('payments', 'Rename')
  await screen.findByRole('textbox', { name: 'Project name' })
  await userEvent.keyboard('billing{Enter}')

  expect(await screen.findByRole('heading', { name: 'billing' })).toBeInTheDocument()
})

it.each(['{Backspace}{Enter}', 'other{Escape}'])('keeps the old name after %s', async (keys) => {
  const { calls } = await show('payments', 'store')

  await choose('store', 'Rename')
  await screen.findByRole('textbox', { name: 'Project name' })
  await userEvent.keyboard(keys)

  expect(await screen.findByTitle('store')).toBeInTheDocument()
  expect(calls).not.toContain('rename_project')
})

it('takes back a deleted project', async () => {
  await show('payments', 'store')

  await choose('store', 'Move to trash')
  expect(await screen.findByText('"store" moved to trash')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Open store' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }))

  await vi.waitFor(() => expect(useProjectStore.getState().projects).toHaveLength(2))
  expect(screen.queryByText('"store" moved to trash')).not.toBeInTheDocument()
})

it('says why an action failed', async () => {
  const { refused } = await show('payments', 'store')
  refused.with = { code: 'DISK_FULL', message: 'the disk is full: nothing was saved', problems: [] }

  await choose('store', 'Duplicate')

  expect(await screen.findByText('the disk is full: nothing was saved')).toBeInTheDocument()
  expect(cards()).toEqual(['store'])
})

it('says why the projects cannot be shown, and tries again', async () => {
  const { refused } = fakeProjects('payments')
  refused.with = { code: 'TOO_NEW', message: 'update the app to open it', problems: [] }
  await useProjectStore.getState().load()
  render(<Home onOpenFolder={() => {}} onOpen={() => {}} onNew={() => {}} />)
  expect(screen.getByRole('alert')).toHaveTextContent('update the app to open it')

  refused.with = undefined
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

  expect(await screen.findByRole('heading', { name: 'payments' })).toBeInTheDocument()
})

it('restores from the trash, and asks before it deletes for good', async () => {
  const { calls } = fakeProjects('a', 'b')
  const store = useProjectStore.getState()
  await store.load()
  for (const project of useProjectStore.getState().projects) await store.deleteProject(project)
  render(<Trash />)

  await userEvent.click(screen.getByRole('button', { name: 'Restore a' }))
  expect(screen.queryByRole('button', { name: 'Restore a' })).not.toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Delete b now' }))
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(calls).not.toContain('delete_project_forever')
  await userEvent.click(screen.getByRole('button', { name: 'Delete b now' }))
  await userEvent.click(screen.getByRole('button', { name: 'Delete now' }))

  expect(await screen.findByText('The trash is empty.')).toBeInTheDocument()
})
