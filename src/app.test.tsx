import { mockIPC } from '@tauri-apps/api/mocks'
import { render, screen, waitFor, waitForElementToBeRemoved, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { events } from '@/ipc'
import { fakeLayout } from '@/test/fake-layout'
import { fakeProjects } from '@/test/fake-projects'
import { App } from './app'

let rust: ReturnType<typeof fakeProjects>

beforeEach(() => {
  fakeLayout()
  rust = fakeProjects('payments', 'store')
})

it('opens on Home', async () => {
  render(<App />)

  expect(
    await screen.findByRole('heading', { name: 'Pick up where you left off' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { current: 'page' })).toHaveAccessibleName('Home')
})

it('opens a new project at once, with its name selected', async () => {
  render(<App />)

  await userEvent.click(await screen.findByRole('button', { name: 'New project' }))
  const field = await screen.findByRole('textbox', { name: 'Project name' })
  expect(field).toHaveFocus()
  await userEvent.keyboard('orders{Enter}')

  expect(await screen.findByRole('button', { name: 'orders', current: 'page' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1, name: 'orders' })).toBeInTheDocument()
})

it('finds a project by its name', async () => {
  render(<App />)
  await screen.findByRole('button', { name: 'store' })

  await userEvent.click(screen.getByRole('button', { name: /^Search or run/ }))
  await userEvent.keyboard('stor{Enter}')

  expect(await screen.findByRole('heading', { level: 1, name: 'store' })).toBeInTheDocument()
})

it('opens a project from the sidebar', async () => {
  render(<App />)

  await userEvent.click(await screen.findByRole('button', { name: 'store' }))

  expect(await screen.findByRole('heading', { level: 1, name: 'store' })).toBeInTheDocument()
})

it('renames an open project from its title', async () => {
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: 'store' }))

  await userEvent.click(within(screen.getByRole('heading', { level: 1 })).getByRole('button'))
  await userEvent.keyboard('shop{Enter}')

  expect(await screen.findByRole('heading', { level: 1, name: 'shop' })).toBeInTheDocument()
})

it('gives the focus back to the title after a rename, and says why one is refused', async () => {
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: 'store' }))
  const title = () => within(screen.getByRole('heading', { level: 1 })).getByRole('button')

  await userEvent.click(title())
  await userEvent.keyboard('{Escape}')
  expect(title()).toHaveFocus()

  rust.refused.with = { code: 'INVALID_VALUE', message: 'the name is too long', problems: [] }
  await userEvent.click(title())
  await userEvent.keyboard('shop{Enter}')
  expect(await screen.findByText('the name is too long')).toBeInTheDocument()
  expect(title()).toHaveTextContent('store')
})

it('goes to a page from the sidebar', async () => {
  render(<App />)

  await userEvent.click(screen.getByRole('button', { name: /^Kit/ }))

  expect(screen.getByRole('heading', { name: 'Kit' })).toBeInTheDocument()
})

it('opens the Kit with K, which adds to the project that was open', async () => {
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: 'store' }))
  await screen.findByRole('heading', { level: 1, name: 'store' })

  await userEvent.keyboard('k')

  expect(await screen.findByRole('heading', { name: 'Kit' })).toBeInTheDocument()
  expect(
    await screen.findByText('The icons you add to this project are listed here.'),
  ).toBeInTheDocument()
})

it('goes to a page from "Search or run"', async () => {
  render(<App />)

  await userEvent.click(screen.getByRole('button', { name: /^Search or run/ }))
  await userEvent.keyboard('kit{Enter}')

  expect(screen.getByRole('heading', { name: 'Kit' })).toBeInTheDocument()
})

it('opens with the splash, ends on Home and does not show it again', async () => {
  render(<App />)
  expect(screen.getByTestId('splash')).toBeInTheDocument()

  await waitForElementToBeRemoved(() => screen.queryByTestId('splash'), { timeout: 3000 })
  await userEvent.click(screen.getByRole('button', { name: /^Kit/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Home' }))

  expect(screen.getByRole('heading', { name: 'Pick up where you left off' })).toBeInTheDocument()
  expect(screen.queryByTestId('splash')).not.toBeInTheDocument()
})

it('opens the page of the agents from the sidebar', async () => {
  render(<App />)

  await userEvent.click(await screen.findByRole('button', { name: 'Connect an AI agent' }))

  expect(screen.getByRole('heading', { name: 'Connect an AI agent' })).toBeInTheDocument()
})

it('shows an agent that connects, and forgets it when it leaves', async () => {
  let clients: string[] = []
  mockIPC(
    (command) => (command === 'connected_agents' ? clients : command === 'list_kit' ? null : []),
    { shouldMockEvents: true },
  )
  render(<App />)
  await screen.findByRole('button', { name: 'Connect an AI agent' })

  clients = ['claude-code', 'cursor-vscode', 'claude-code']
  await events.agentsChanged.emit()
  const row = await screen.findByRole('button', { name: /Claude Code, Cursor/ })
  expect(row).toHaveTextContent('Connected')

  clients = []
  await events.agentsChanged.emit()
  expect(await screen.findByRole('button', { name: 'Connect an AI agent' })).toBeInTheDocument()
})

it('opens the project that was on the screen the last time, in its last view', async () => {
  const first = render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: 'store' }))
  await screen.findByRole('heading', { level: 1, name: 'store' })
  await userEvent.click(screen.getByRole('radio', { name: 'Both' }))
  await waitFor(() => expect(rust.calls).toContain('save_view'))
  // it is not the one to go back to
  await userEvent.click(screen.getByRole('button', { name: /^Kit/ }))
  first.unmount()

  render(<App />)

  expect(await screen.findByRole('heading', { level: 1, name: 'store' })).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: 'Both' })).toBeChecked()
  // a wide window has them open with the canvas alone: the view was not known too late
  expect(screen.getByRole('button', { name: /^Details/, pressed: false })).toBeInTheDocument()
})

it('opens on Home when the person was there', async () => {
  const first = render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: 'store' }))
  await screen.findByRole('heading', { level: 1, name: 'store' })
  await userEvent.click(screen.getByRole('button', { name: 'Home' }))
  first.unmount()

  render(<App />)

  expect(
    await screen.findByRole('heading', { name: 'Pick up where you left off' }),
  ).toBeInTheDocument()
  expect(rust.screen.project).toBeNull()
})

it('opens on Home without an error when the last project is not known', async () => {
  mockIPC((command) => {
    if (command === 'get_project_on_screen') throw { code: 'INTERNAL', message: 'no', problems: [] }
    return command === 'list_kit' ? null : []
  })
  render(<App />)

  await waitForElementToBeRemoved(() => screen.queryByTestId('splash'), { timeout: 3000 })
  expect(screen.getByRole('button', { current: 'page' })).toHaveAccessibleName('Home')
  expect(screen.queryByText('no')).toBeNull()
})

it('says on Home that the projects cannot be read, and not that the last one is in the trash', async () => {
  mockIPC((command) => {
    if (command === 'get_project_on_screen') return '01931b9e-7c1a-7000-8000-000000000001'
    if (command === 'list_projects') throw { code: 'INTERNAL', message: 'no', problems: [] }
    return command === 'list_kit' ? null : []
  })
  render(<App />)

  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  expect(screen.queryByText('This project is in the trash.')).toBeNull()
})
