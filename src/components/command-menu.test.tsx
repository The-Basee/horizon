import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Box } from 'lucide-react'
import { afterEach, expect, it, vi } from 'vitest'
import { type Command, useCommandStore, useCommands } from '@/stores/command-store'
import { CommandMenu } from './command-menu'
import { ShortcutHelp } from './shortcut-help'

const platform = vi.hoisted(() => ({ isMac: false }))
vi.mock('@/lib/platform', () => platform)
afterEach(() => {
  platform.isMac = false
  useCommandStore.setState({ isOpen: false })
})

const command = (label: string, run = vi.fn()): Command => ({
  id: `run-${label}`,
  label,
  group: 'Actions',
  icon: Box,
  run,
})

function Page({ commands }: { commands: Command[] }) {
  useCommands(commands)
  return null
}

it('command_list_opens_and_runs: the shortcut opens it, typing finds, Enter runs', async () => {
  const run = vi.fn()
  render(
    <>
      <Page commands={[command('Export'), command('Tidy up', run)]} />
      <CommandMenu />
    </>,
  )

  await userEvent.keyboard('{Control>}k{/Control}')
  await userEvent.type(screen.getByRole('combobox'), 'tidy')
  expect(screen.queryByRole('option', { name: 'Export' })).not.toBeInTheDocument()
  await userEvent.keyboard('{Enter}')

  expect(run).toHaveBeenCalledOnce()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('says so when nothing has the name', async () => {
  const page = [command('Export')]
  render(
    <>
      <Page commands={page} />
      <CommandMenu />
    </>,
  )

  await userEvent.keyboard('{Control>}k{/Control}')
  // 'run' is in the id of the action, not in its name
  await userEvent.type(screen.getByRole('combobox'), 'run')

  expect(screen.getByText('Nothing has this name.')).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('forgets the actions of a page that is closed', async () => {
  const page = [command('Export')]
  const { rerender } = render(
    <>
      <Page commands={page} />
      <CommandMenu />
    </>,
  )
  rerender(<CommandMenu />)

  await userEvent.keyboard('{Control>}k{/Control}')

  expect(screen.queryByRole('option')).not.toBeInTheDocument()
})

it('opens with Cmd+K on macOS, where Ctrl+K belongs to the text fields', async () => {
  platform.isMac = true
  render(<CommandMenu />)

  await userEvent.keyboard('{Control>}k{/Control}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await userEvent.keyboard('{Meta>}k{/Meta}')

  expect(screen.getByRole('dialog', { name: 'Search or run' })).toBeInTheDocument()
})

it('lists every shortcut with "?", and from the commands, which show their keys', async () => {
  render(
    <>
      <Page commands={[{ ...command('Undo'), shortcut: 'undo' }]} />
      <CommandMenu />
      <ShortcutHelp />
    </>,
  )

  await userEvent.keyboard('?')
  expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toHaveTextContent(
    /UndoCtrl Z.*Pin or unpinShift P/,
  )
  await userEvent.keyboard('{Escape}{Control>}k{/Control}')
  expect(screen.getByRole('option', { name: 'Undo' })).toHaveTextContent('UndoCtrl Z')
  await userEvent.click(screen.getByRole('option', { name: 'Keyboard shortcuts' }))
  expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
})
