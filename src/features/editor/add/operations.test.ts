import { expect, it } from 'vitest'
import type { Diagram, KitHit } from '@/ipc'
import { addOperations, around, readText } from './operations'

const POSTGRES: KitHit = { key: 'postgresql', name: 'PostgreSQL', category: 'database' }

/** Cloud holds Backend, which holds API, and Data, which holds DB. Web is outside. */
const DIAGRAM: Diagram = {
  groups: [
    { id: 'cloud', name: 'Cloud' },
    { id: 'backend', name: 'Backend', group: 'cloud' },
    { id: 'data', name: 'Data', group: 'cloud' },
  ],
  components: [
    { id: 'api', name: 'API', group: 'backend' },
    { id: 'db', name: 'DB', group: 'data' },
    { id: 'web', name: 'Web' },
  ],
}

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
  expect(addOperations({ text, hit: POSTGRES, group: null, from: [] })).toMatchObject([
    { op: 'add_component', name, icon: 'postgresql' },
  ])
})

it('gives an illustration its own form', () => {
  const hit: KitHit = { key: 'illustration:doctor', name: 'Doctor', pack: 'illustrations' }

  expect(addOperations({ text: 'doctor', hit, group: null, from: [] })).toMatchObject([
    { icon: 'illustration:doctor', form: 'illustration' },
  ])
})

it('does not repeat a number that is in the name of the icon', () => {
  const hit: KitHit = { key: 'route-53', name: 'Route 53', category: 'network' }

  expect(addOperations({ text: 'aws route 53', hit, group: null, from: [] })).toMatchObject([
    { name: 'Route 53' },
  ])
})

it('makes one batch with the component first, then its connections', () => {
  const operations = addOperations({
    text: 'Ledger',
    hit: null,
    group: 'data',
    from: ['api', 'web'],
  })

  expect(operations).toEqual([
    {
      op: 'add_component',
      ref: 'new',
      name: 'Ledger',
      subtitle: null,
      icon: undefined,
      group: 'data',
    },
    { op: 'connect', from: 'api', to: 'new' },
    { op: 'connect', from: 'web', to: 'new' },
  ])
})

it.each([
  ['nothing', [], null, []],
  ['a component at the top', ['web'], null, ['web']],
  ['a component in a group', ['api'], 'backend', ['api']],
  // the core refuses a connection between a group and its member
  ['a group', ['data'], 'data', []],
  ['two components with a common group', ['api', 'db'], 'cloud', ['api', 'db']],
  ['two components with nothing in common', ['api', 'web'], null, ['api', 'web']],
  ['a component and the group of another', ['api', 'data'], 'cloud', ['api', 'data']],
  ['a component that was removed', ['gone', 'api'], 'backend', ['api']],
])('beside %s', (_, selection, group, from) => {
  expect(around(DIAGRAM, selection)).toEqual({ group, from })
})
