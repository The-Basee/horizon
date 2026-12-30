import { expect, it } from 'vitest'
import { readFlowchart } from './read-flowchart'
import { summary } from './summary'
import { namesOf, toDiagram } from './to-diagram'

const KIT = new Map([
  ['PostgreSQL', 'postgresql'],
  ['database', 'database'],
  ['Google Cloud', 'gcp'],
  ['Google', 'google'],
])

function flowchart(text: string) {
  const reading = readFlowchart({ text: `flowchart LR\n${text}`, linesBefore: 0 })
  if ('problem' in reading) throw new Error(reading.problem)
  return reading.flowchart
}

const components = (text: string) =>
  toDiagram(flowchart(text), KIT).components?.map(({ name, subtitle, icon }) => [
    name,
    subtitle,
    icon,
  ])

it('takes the icon of the name, then of the shape, then none', () => {
  expect(components('a[(PostgreSQL)]\nb[(Orders)]\nc[Orders]')).toEqual([
    ['PostgreSQL', null, 'postgresql'],
    ['Orders', null, 'database'],
    ['Orders', null, null],
  ])
})

it('makes a subtitle of the second line only when the first one is in the kit', () => {
  const text = 'a["PostgreSQL<br/>Main database"]\nb["Order<br/>service"]\nc["Google<br/>Cloud"]'

  expect(components(text)).toEqual([
    ['PostgreSQL', 'Main database', 'postgresql'],
    ['Order service', null, null],
    ['Google Cloud', null, 'gcp'],
  ])
  expect(namesOf(flowchart(text))).toEqual(
    expect.arrayContaining(['database', 'PostgreSQL', 'Google Cloud', 'Google']),
  )
})

it('cuts a text that the core would refuse', () => {
  const [name] = components(`a[${'é'.repeat(100)}]`)?.[0] ?? []

  expect(name).toBe(`${'é'.repeat(79)}…`)
})

it('says what was found and what was ignored', () => {
  expect(summary(flowchart('a --> b\nclick a "https://x.y"\nstyle a fill:#fff'))).toBe(
    '2 components, 1 connection. Ignored: 1 style, 1 link.',
  )
})
