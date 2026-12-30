import { mockIPC } from '@tauri-apps/api/mocks'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { AgentSetup } from '@/ipc'
import { useAgentStore } from '@/stores/agent-store'
import { Agents } from './agents'

const SETUP: AgentSetup = {
  claude_code: "claude mcp add horizon -- '/opt/My Apps/horizon-mcp'",
  cursor: '{ "mcpServers": {} }',
  command: '/opt/My Apps/horizon-mcp',
  place: 'ready',
}

const show = async (setup: Partial<AgentSetup> = {}) => {
  mockIPC((command) => (command === 'agent_setup' ? { ...SETUP, ...setup } : undefined))
  render(<Agents />)
  return within(await screen.findByRole('region', { name: 'Claude Code' }))
}

it('copies the command of a client', async () => {
  const user = userEvent.setup()
  const card = await show()

  await user.click(card.getByRole('button', { name: 'Copy for Claude Code' }))

  expect(await navigator.clipboard.readText()).toBe(SETUP.claude_code)
  expect(card.getByText('Copied')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('selects the text when the clipboard is refused', async () => {
  const user = userEvent.setup()
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('refused'))
  const card = await show()

  await user.click(card.getByRole('button', { name: 'Copy for Claude Code' }))

  expect(getSelection()?.toString()).toBe(SETUP.claude_code)
  expect(card.queryByText('Copied')).not.toBeInTheDocument()
})

it.each([
  ['missing', /Install Horizon again/],
  ['temporary', /this path will change/],
] as const)('warns when the program is %s', async (place, text) => {
  await show({ place })

  expect(screen.getByRole('alert')).toHaveTextContent(text)
})

it('shows which agents are connected', async () => {
  useAgentStore.setState({ agents: ['Claude Code', 'goose'] })
  const claude = await show()

  expect(claude.getByRole('status')).toHaveTextContent(/^Connected$/)
  const state = (name: string) =>
    within(screen.getByRole('region', { name })).getByRole('status').textContent
  expect(state('Cursor')).toBe('')
  expect(state('Another MCP client')).toBe('goose connected')

  act(() => useAgentStore.setState({ agents: [] }))
  expect(claude.getByRole('status')).toBeEmptyDOMElement()
})
