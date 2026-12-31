import { expect, it } from 'vitest'
import { agentOf } from './agent-name'

it('gives the name people know to the agent of a change', () => {
  expect(agentOf('agent:claude-code')).toBe('Claude Code')
  expect(agentOf('agent:my-client')).toBe('my-client')
})

it('gives none for a change of the person, or when nothing changed', () => {
  expect(agentOf('user')).toBeNull()
  expect(agentOf(null)).toBeNull()
})
