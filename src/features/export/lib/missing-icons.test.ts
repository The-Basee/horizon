import { expect, it } from 'vitest'
import { missingIcons } from './missing-icons'

/** Without the marks around the names, which are not seen. */
const said = (...args: Parameters<typeof missingIcons>) =>
  missingIcons(...args)?.replace(/[\u2068\u2069]/g, '') ?? null

const component = (name: string, icon?: string) => ({ id: name, name, icon })

it('names the components and the groups, and nothing else', () => {
  const diagram = {
    components: [component('Lambda', 'aws:lambda'), component('Redis', 'redis'), component('Box')],
    groups: [component('VPC', 'aws:vpc')],
  }

  expect(said(diagram, ['aws:lambda', 'aws:vpc'])).toBe('2 icons are missing: Lambda and VPC.')
  expect(said(diagram, [])).toBeNull()
})

it('names the first three that have the same icon, and counts the others', () => {
  const components = ['A', 'B', 'C', 'D', 'E'].map((name) => component(name, 'aws:lambda'))

  expect(said({ components }, ['aws:lambda'])).toBe('1 icon is missing: A, B, C, and 2 more.')
  expect(said({ components: components.slice(0, 3) }, ['aws:lambda'])).toBe(
    '1 icon is missing: A, B, and C.',
  )
})

it('cuts a long name', () => {
  const components = [component('Service that sends the invoices of the customers', 'aws:lambda')]

  expect(said({ components }, ['aws:lambda'])).toBe(
    '1 icon is missing: Service that sends the invoices….',
  )
})

it('keeps a right-to-left name in its place', () => {
  const components = [component('خدمة', 'aws:lambda'), component('عميل', 'aws:lambda')]

  expect(missingIcons({ components }, ['aws:lambda'])).toBe(
    '1 icon is missing: \u2068خدمة\u2069 and \u2068عميل\u2069.',
  )
})
