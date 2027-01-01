import { expect, it } from 'vitest'
import type { KitHit } from '@/ipc'
import { addOperations, readText } from './operations'

const POSTGRES: KitHit = { key: 'postgresql', name: 'PostgreSQL', category: 'database' }

it.each([
  ['redis', { name: 'redis', subtitle: null }],
  [' PostgreSQL 16 | main database ', { name: 'PostgreSQL 16', subtitle: 'main database' }],
  ['API |', { name: 'API', subtitle: null }],
  ['API | a | b', { name: 'API', subtitle: 'a | b' }],
])('reads "%s"', (text, expected) => {
  expect(readText(text)).toEqual(expected)
})

it.each([
  ['postg', 'PostgreSQL'],
  ['postgresql', 'PostgreSQL'],
  ['postgresql 16', 'PostgreSQL 16'],
  ['postgresqlite', 'PostgreSQL'],
  ['postgres 16', 'PostgreSQL 16'],
  ['pg v16.2', 'PostgreSQL v16.2'],
  ['postgres sql', 'PostgreSQL'],
])('names what was typed as "%s" with the icon of PostgreSQL "%s"', (text, name) => {
  expect(addOperations({ text, hit: POSTGRES, from: [] })).toMatchObject([
    { op: 'add_component', name, icon: 'postgresql' },
  ])
})

it('does not repeat a number that is in the name of the icon', () => {
  const hit: KitHit = { key: 'route-53', name: 'Route 53', category: 'network' }

  expect(addOperations({ text: 'aws route 53', hit, from: [] })).toMatchObject([
    { name: 'Route 53' },
  ])
})

it('makes one batch with the component first, then its connections', () => {
  const operations = addOperations({
    text: 'Ledger',
    hit: null,
    from: ['api', 'web'],
  })

  expect(operations).toEqual([
    {
      op: 'add_component',
      ref: 'new',
      name: 'Ledger',
      subtitle: null,
      icon: undefined,
    },
    { op: 'connect', from: 'api', to: 'new' },
    { op: 'connect', from: 'web', to: 'new' },
  ])
})
