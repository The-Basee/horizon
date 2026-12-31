import { expect, it } from 'vitest'
import type { Diagram, KitHit } from '@/ipc'
import { parse } from './parse'
import { type Choices, planOf } from './plan'

const POSTGRES: KitHit = {
  key: 'postgresql',
  name: 'PostgreSQL',
  category: 'database',
  pack: 'tech',
}
const BROWSER: KitHit = { key: 'browser', name: 'Browser', category: 'client', pack: 'generic' }
const HITS = new Map([
  ['postgres', POSTGRES],
  ['pg', POSTGRES],
  ['postgres 16', POSTGRES],
  ['web', BROWSER],
])
const API = { id: 'api', name: 'API' }

function plan(text: string, diagram: Diagram = {}, choices: Choices = {}) {
  const result = parse(text)
  if ('problem' in result) throw new Error(result.problem.message)
  return planOf(result.lines, diagram, HITS, choices)
}
const operations = (text: string, diagram?: Diagram) => plan(text, diagram).operations

it('uses API again, makes PostgreSQL and connects them', () => {
  expect(operations('api > postgres: SQL', { components: [API] })).toEqual([
    {
      op: 'add_component',
      ref: 'c0',
      name: 'PostgreSQL',
      subtitle: null,
      icon: 'postgresql',
      group: null,
    },
    { op: 'connect', from: 'api', to: 'c0', kind: 'request', label: 'SQL' },
  ])
})

it('reuses_by_alias, after the exact name', () => {
  const main = { id: 'main', name: 'Main database', icon: 'postgresql' }

  expect(operations('api > postgres', { components: [API, main] })).toMatchObject([{ to: 'main' }])
  const exact = { id: 'exact', name: 'Postgres' }
  expect(operations('api > postgres', { components: [API, main, exact] })).toMatchObject([
    { to: 'exact' },
  ])
})

it('uses a component again only with the same version', () => {
  const plain = { id: 'plain', name: 'PostgreSQL', icon: 'postgresql' }
  const other = { id: 'other', name: 'PostgreSQL 16', icon: 'postgresql' }

  expect(operations('postgres 16', { components: [plain] })).toMatchObject([
    { op: 'add_component', name: 'PostgreSQL 16' },
  ])
  expect(operations('api > postgres 16', { components: [API, plain, other] })).toMatchObject([
    { op: 'connect', to: 'other' },
  ])
})

it('keeps what was typed beside a drawing, and a version after a product', () => {
  expect(operations('web > postgres 16')).toMatchObject([
    { name: 'web', icon: 'browser' },
    { name: 'PostgreSQL 16', icon: 'postgresql' },
    { op: 'connect' },
  ])
})

it('makes one component for a name that comes back, also by another name of its icon', () => {
  const made = operations('a > postgres\npg > A\nPostgreSQL > b')

  expect(made.filter(({ op }) => op === 'add_component')).toMatchObject([
    { name: 'a' },
    { name: 'PostgreSQL' },
    { name: 'b' },
  ])
  expect(made.slice(3)).toMatchObject([
    { from: 'c0', to: 'c1' },
    { from: 'c1', to: 'c0' },
    { from: 'c1', to: 'c2' },
  ])
})

it('connects each target of a step with each one of the next', () => {
  expect(operations('a, b > c, d').slice(4)).toMatchObject([
    { from: 'c0', to: 'c2' },
    { from: 'c0', to: 'c3' },
    { from: 'c1', to: 'c2' },
    { from: 'c1', to: 'c3' },
  ])
})

it('puts an item in its group, which is made when it does not exist', () => {
  expect(operations('Server / API ~> Server / Worker', { components: [API] })).toEqual([
    { op: 'add_group', ref: 'g0', name: 'Server' },
    {
      op: 'add_component',
      ref: 'c0',
      name: 'Worker',
      subtitle: null,
      icon: undefined,
      group: 'g0',
    },
    { op: 'move_to_group', target: 'api', group: 'g0' },
    { op: 'connect', from: 'api', to: 'c0', kind: 'async', label: null },
  ])
})

it('does not take an item out of another group, but makes one of the same name', () => {
  const diagram = {
    groups: [
      { id: 'eu', name: 'EU' },
      { id: 'us', name: 'US' },
    ],
    components: [{ ...API, group: 'eu' }],
  }

  expect(operations('eu / api > us / api', diagram)).toMatchObject([
    { op: 'add_component', ref: 'c0', group: 'us' },
    { op: 'connect', from: 'api', to: 'c0' },
  ])
})

it('changes the subtitle that is written, and connects a group by its name', () => {
  const diagram = { components: [API], groups: [{ id: 'data', name: 'Data' }] }

  expect(operations('api | Go > data', diagram)).toEqual([
    { op: 'update_component', target: 'api', patch: { subtitle: 'Go' } },
    { op: 'connect', from: 'api', to: 'data', kind: 'request', label: null },
  ])
})

it('ambiguous_name_asks, once for a name, then uses the choice', () => {
  const diagram = { components: [API, { id: 'other', name: 'Api', subtitle: 'Go' }] }

  const { questions } = plan('api > web\napi > db', diagram)

  expect(questions.map(({ candidates }) => candidates.map(({ id }) => id))).toEqual([
    ['api', 'other'],
  ])
  const chosen = plan('api > web', diagram, { [questions[0]?.key ?? '']: 'other' })
  expect(chosen.operations.at(-1)).toMatchObject({ from: 'other', to: 'c0' })
})

it('one_batch_for_many_lines: 10 lines are one list of operations', () => {
  const text = Array.from({ length: 10 }, (_, index) => `s${index} > s${index + 1}`).join('\n')

  expect(operations(text)).toHaveLength(21)
})
