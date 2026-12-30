import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { findSources } from './find-flowcharts'
import { type Flowchart, readFlowchart } from './read-flowchart'

const folder = join(process.cwd(), 'src/features/import-mermaid/examples')
const examples = readdirSync(folder)
  .filter((file) => file.endsWith('.mmd'))
  .map((file) => file.replace('.mmd', ''))
const readFile = (file: string) => readFileSync(join(folder, file), 'utf8').replaceAll('\r\n', '\n')

const read = (text: string) => readFlowchart({ text, linesBefore: 0 })
const problem = (text: string) => {
  const reading = read(text)
  return 'problem' in reading ? reading.problem : undefined
}

/** One line for each item, as in `examples/*.txt`. */
function written({ title, direction, groups, components, connections, ignored }: Flowchart) {
  const place = (group: string | null) => (group ? ` in ${group}` : '')
  return [
    `${direction}${title ? ` "${title}"` : ''}`,
    ...groups.map(
      ({ id, name, group, direction }) =>
        `[${id}] ${name}${place(group)}${direction ? ` ${direction}` : ''}`,
    ),
    ...components.map(
      ({ id, lines, isDatabase, group }) =>
        `${id} ${lines.join(' / ')}${isDatabase ? ' <database>' : ''}${place(group)}`,
    ),
    ...connections.map(
      ({ from, to, kind, label }) => `${from} ${kind} ${to}${label ? `: ${label}` : ''}`,
    ),
    ...Object.entries(ignored)
      .filter(([, count]) => count > 0)
      .map(([what, count]) => `ignored ${what} ${count}`),
  ].join('\n')
}

it('has the ten examples', () => {
  expect(examples).toHaveLength(10)
})

// also the guard of the parser: another version that answers something else fails here
it.each(examples)('reads everything of %s', (name) => {
  const reading = read(readFile(`${name}.mmd`))

  const answer = 'problem' in reading ? reading.problem : written(reading.flowchart)
  expect(`${answer}\n`).toBe(readFile(`${name}.txt`))
})

it.each(['sequenceDiagram\n  A->>B: Hi', 'hello', 'pie\n  "a": 1'])(
  'says that only flowcharts are read: %s',
  (text) => {
    expect(problem(text)).toBe('Horizon imports Mermaid flowcharts only.')
  },
)

it('names the line of an error, also inside a Markdown file', () => {
  const file = '# Title\r\n\r\n```mermaid\r\nflowchart LR\r\n  a[Web --> b\r\n```\r\n'

  const [source] = findSources(file)

  expect(source && readFlowchart(source)).toEqual({ problem: expect.stringMatching(/^Line 5: /) })
  expect(problem('flowchart LR\n  a[Web --> b')).toMatch(/^Line 2: /)
})

it('finds each diagram of a Markdown file, and no other code', () => {
  const file = '```js\nlet a\n```\n```mermaid\nflowchart LR\n```\ntext\n~~~mermaid\ngraph TD\n~~~\n'

  expect(findSources(file)).toEqual([
    { text: 'flowchart LR\n', linesBefore: 4 },
    { text: 'graph TD\n', linesBefore: 8 },
  ])
  expect(findSources('graph TD')).toEqual([{ text: 'graph TD', linesBefore: 0 }])
})

it('refuses more than 500 components, with the limit', () => {
  const chain = (count: number) =>
    `flowchart LR\n${Array.from({ length: count }, (_, n) => `  n${n}[Node ${n}]`).join('\n')}`

  expect(problem(chain(500))).toBeUndefined()
  expect(problem(chain(501))).toBe('This flowchart has 501 components. A diagram has at most 500.')
})
