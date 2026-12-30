import type { Diagram } from '@/ipc'
import type { Flowchart } from './read-flowchart'

/** The longest texts the core accepts, in visible characters. */
const LONGEST = { name: 80, subtitle: 120, label: 60 }

/** The names to look for in the kit. */
export function namesOf({ components }: Flowchart): string[] {
  return [
    ...new Set([
      'database',
      ...components.flatMap(({ lines }) => [lines.join(' '), lines[0] ?? '']),
    ]),
  ]
}

/** `icons` holds the key of each name that the kit has. */
export function toDiagram(flowchart: Flowchart, icons: Map<string, string>): Diagram {
  const { title, direction, groups, components, connections } = flowchart
  // in the order in which the core will make them, so that the preview has the layout of the project
  let next = 0
  const newId = () => `i${String(next++).padStart(5, '0')}`
  const ids = new Map([...groups, ...components].map(({ id }) => [id, newId()]))
  const idOf = (id: string) => ids.get(id) ?? id

  return {
    title: title ? cut(title, LONGEST.name) : undefined,
    direction,
    groups: groups.map(({ id, name, group, direction }) => ({
      id: idOf(id),
      name: cut(name, LONGEST.name),
      group: group === null ? null : idOf(group),
      direction,
    })),
    components: components.map(({ id, lines, isDatabase, group }) => {
      const whole = lines.join(' ')
      const [first = whole, ...rest] = lines
      const icon = icons.get(whole)
      const iconOfFirst = icon ? undefined : icons.get(first)
      return {
        id: idOf(id),
        name: cut(iconOfFirst ? first : whole, LONGEST.name),
        subtitle: iconOfFirst ? cut(rest.join(' '), LONGEST.subtitle) : null,
        icon: icon ?? iconOfFirst ?? (isDatabase ? icons.get('database') : null) ?? null,
        group: group === null ? null : idOf(group),
      }
    }),
    connections: connections.map(({ from, to, kind, label }) => ({
      id: newId(),
      from: idOf(from),
      to: idOf(to),
      kind,
      label: label ? cut(label, LONGEST.label) : null,
    })),
  }
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

function cut(text: string, longest: number): string {
  const letters = [...graphemes.segment(text)]
  if (letters.length <= longest) return text
  const start = letters.slice(0, longest - 1).map(({ segment }) => segment)
  return `${start.join('').trimEnd()}…`
}
