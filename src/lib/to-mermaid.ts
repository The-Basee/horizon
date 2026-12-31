import type { Connection, Diagram, ItemId } from '@/ipc'

const ARROWS: Record<NonNullable<Connection['kind']>, string> = {
  request: '-->',
  async: '-.->',
  two_way: '<-->',
  relation: '---',
}

const SIGNS: Record<string, string> = {
  '"': '#quot;',
  '#': '#35;',
  '&': '#amp;',
  '<': '#lt;',
  '>': '#gt;',
  '\\': '#92;',
  '`': '#96;',
}

/** A text that Mermaid shows as it is written. */
const quoted = (text: string) =>
  `"${text.replaceAll(/["#&<>\\`]/g, (sign) => SIGNS[sign] ?? sign)}"`

/** The diagram as a Mermaid flowchart. Icons, colours, notes and places are lost: Mermaid has its own. */
export function toMermaid(diagram: Diagram): string {
  const { title, direction = 'LR', groups = [], components = [], connections = [] } = diagram
  const names = new Map([...groups, ...components].map(({ id }, index) => [id, `n${index + 1}`]))

  const inside = (group: ItemId | null, indent: string): string[] => [
    ...components
      .filter((component) => (component.group ?? null) === group)
      .map(({ id, name, subtitle }) => {
        const text = [name, ...(subtitle ? [subtitle] : [])].map((line) =>
          quoted(line).slice(1, -1),
        )
        return `${indent}${names.get(id)}["${text.join('<br/>')}"]`
      }),
    ...groups
      .filter((one) => (one.group ?? null) === group)
      .flatMap(({ id, name, direction }) => [
        `${indent}subgraph ${names.get(id)}[${quoted(name)}]`,
        ...(direction ? [`${indent}  direction ${direction}`] : []),
        ...inside(id, `${indent}  `),
        `${indent}end`,
      ]),
  ]

  return [
    ...(title?.trim() ? ['---', `title: ${JSON.stringify(title)}`, '---'] : []),
    `flowchart ${direction}`,
    ...inside(null, '  '),
    ...connections.map(({ from, to, kind = 'request', label }) => {
      const text = label ? `|${quoted(label)}|` : ''
      return `  ${names.get(from)} ${ARROWS[kind]}${text} ${names.get(to)}`
    }),
    '',
  ].join('\n')
}
