import { expect, it } from 'vitest'
import type { Diagram } from '@/ipc'
import { toMermaid } from '@/lib/to-mermaid'
import { readFlowchart } from './read-flowchart'
import { toDiagram } from './to-diagram'

/** With the names in the place of the ids, which are new each time. */
function named({ title, direction, groups = [], components = [], connections = [] }: Diagram) {
  const names = new Map([...groups, ...components].map(({ id, name }) => [id, name]))
  const nameOf = (id: string | null | undefined) => (id ? names.get(id) : null)
  return {
    title,
    direction,
    groups: groups.map(({ name, group, direction = null }) => [name, nameOf(group), direction]),
    components: components
      .map(({ name, subtitle, group }) => [
        [name, subtitle].filter(Boolean).join(' '),
        nameOf(group),
      ])
      .sort(),
    connections: connections.map(({ from, to, kind = 'request', label = null }) => [
      nameOf(from),
      kind,
      nameOf(to),
      label,
    ]),
  }
}

it('mermaid_reads_back: what is copied is the same diagram when it is imported', () => {
  const diagram: Diagram = {
    title: 'Shop: "v2" # 1',
    direction: 'TB',
    groups: [
      { id: 'cloud', name: 'Cloud "EU"', direction: 'LR' },
      { id: 'data', name: 'Data', group: 'cloud' },
    ],
    components: [
      { id: 'web', name: 'Web app', subtitle: 'Next.js 16' },
      { id: 'api', name: 'R&D <API> #35; `x`', group: 'cloud' },
      { id: 'db', name: 'end', group: 'data' },
      { id: 'mail', name: 'خدمة [mail] | 50%' },
    ],
    connections: [
      { id: '1', from: 'web', to: 'api', label: 'HTTPS "fast" | a>b' },
      { id: '2', from: 'api', to: 'db', kind: 'two_way' },
      { id: '3', from: 'api', to: 'mail', kind: 'async', label: 'events' },
      { id: '4', from: 'mail', to: 'cloud', kind: 'relation' },
      { id: '5', from: 'web', to: 'web' },
    ],
  }

  const reading = readFlowchart({ text: toMermaid(diagram), linesBefore: 0 })

  // the kit knows this name, so the second line is a subtitle again
  const icons = new Map([['Web app', 'nextdotjs']])
  if ('problem' in reading) throw new Error(reading.problem)
  expect(named(toDiagram(reading.flowchart, icons))).toEqual(named(diagram))
})
