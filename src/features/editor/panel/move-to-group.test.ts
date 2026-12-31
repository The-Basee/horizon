import { expect, it } from 'vitest'
import type { Diagram } from '@/ipc'
import { groupChoices, groupOf, moveOperations, NO_GROUP } from './move-to-group'

const DIAGRAM: Diagram = {
  groups: [
    { id: 'server', name: 'Server', group: 'cloud' },
    { id: 'cloud', name: 'Cloud' },
    { id: 'client', name: 'Client' },
  ],
  components: [
    { id: 'api', name: 'API', group: 'server' },
    { id: 'web', name: 'Web' },
  ],
}

it('writes a nested group after the ones that hold it', () => {
  expect(groupChoices(DIAGRAM, ['api']).map(({ label }) => label)).toEqual([
    'No group',
    'Client',
    'Cloud',
    'Cloud / Server',
  ])
})

it('never offers a group to itself or to what it holds', () => {
  expect(groupChoices(DIAGRAM, ['cloud']).map(({ value }) => value)).toEqual([NO_GROUP, 'client'])
})

it('tells the group that all the items share', () => {
  expect(groupOf(DIAGRAM, ['api'])).toBe('server')
  expect(groupOf(DIAGRAM, ['web'])).toBe(NO_GROUP)
  expect(groupOf(DIAGRAM, ['api', 'web'])).toBeNull()
})

it('moves a member with its selected group, and not out of it', () => {
  expect(moveOperations(DIAGRAM, ['server', 'api', 'web'], 'client')).toEqual([
    { op: 'move_to_group', target: 'server', group: 'client' },
    { op: 'move_to_group', target: 'web', group: 'client' },
  ])
})

it('leaves the items that are already there', () => {
  expect(moveOperations(DIAGRAM, ['api', 'web'], 'server')).toEqual([
    { op: 'move_to_group', target: 'web', group: 'server' },
  ])
})
