import { markdownLanguage } from '@codemirror/lang-markdown'
import type { Component, Diagram, ItemId } from '@/ipc'

/** What the address of a link to a component starts with. On GitHub it goes nowhere, and does no harm. */
const TO_COMPONENT = '#c-'

export const MISSING = 'This component is not in the diagram any more.'

type ComponentLink = {
  id: ItemId
  from: number
  to: number
  /** What it says, as it is written in the Markdown. */
  label: { from: number; to: number }
}

/** The component that an address goes to, or `null`. */
export const componentOf = (address: string): ItemId | null =>
  address.startsWith(TO_COMPONENT) ? address.slice(TO_COMPONENT.length) : null

/** A name that shows as it is. `table.rs` writes a name the same way. */
const safe = (name: string) => name.replace(/[\\|<>[\]*_`~&$]/g, '\\$&')
const plain = (label: string) => label.replace(/\\([!-/:-@[-`{-~])/g, '$1')

export const linkTo = ({ id, name }: Pick<Component, 'id' | 'name'>) =>
  `[${safe(name)}](${TO_COMPONENT}${id})`

/** The links to components, in the order of the text. What is in a block of code is not a link. */
export function linksOf(text: string): ComponentLink[] {
  // most documents have none, and reading a long one takes time
  if (!text.includes(`(${TO_COMPONENT}`)) return []
  const links: ComponentLink[] = []
  markdownLanguage.parser.parse(text).iterate({
    enter: ({ name, from, to, node }) => {
      if (name !== 'Link') return
      const address = node.getChild('URL')
      const id = address && componentOf(text.slice(address.from, address.to))
      const end = node.getChildren('LinkMark')[1]
      if (id && end) links.push({ id, from, to, label: { from: from + 1, to: end.from } })
    },
  })
  return links
}

/** The text after a change of the diagram: a link that said the old name of its component says the new one. */
export function withNewNames(text: string, before: Diagram, after: Diagram): string {
  const names = new Map(before.components?.map(({ id, name }) => [id, name]))
  const renamed = new Map(
    after.components?.flatMap(({ id, name }) => {
      const old = names.get(id)
      return old === undefined || old === name ? [] : [[id, { old, name }] as const]
    }),
  )
  if (renamed.size === 0) return text
  return linksOf(text).reduceRight((next, { id, label }) => {
    const change = renamed.get(id)
    if (!change || plain(text.slice(label.from, label.to)) !== change.old) return next
    return next.slice(0, label.from) + safe(change.name) + next.slice(label.to)
  }, text)
}
