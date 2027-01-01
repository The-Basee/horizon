import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Preview } from '../preview/preview'
import { insertDiagram, table } from './blocks'
import type { Action } from './edit'
import { bold, code, italic, link } from './inline'
import { checklist, heading, list, quote } from './lines'

/** Runs an action on a text where `[[` and `]]` are the ends of the selection, or `||` the cursor. */
function run(action: Action, marked: string): string {
  const text = marked.replace(/\[\[|\]\]|\|\|/g, '')
  const cursor = marked.indexOf('||')
  const from = cursor === -1 ? marked.indexOf('[[') : cursor
  const to = cursor === -1 ? marked.indexOf(']]') - 2 : cursor
  const { changes, selection } = action(text, { from, to })
  let next = text
  for (const change of changes.toReversed()) {
    next = next.slice(0, change.from) + change.insert + next.slice(change.to)
  }
  const [a, b] = [selection.from, selection.to]
  if (a === b) return `${next.slice(0, a)}||${next.slice(a)}`
  return `${next.slice(0, a)}[[${next.slice(a, b)}]]${next.slice(b)}`
}

it.each<[string, Action, string, string]>([
  ['a word', bold, 'a [[word]] here', 'a **[[word]]** here'],
  ['a word again', bold, 'a **[[word]]** here', 'a [[word]] here'],
  ['a word with its marks', bold, 'a [[**word**]] here', 'a [[word]] here'],
  ['spaces around the word', bold, 'a[[ word ]]here', 'a **[[word]]** here'],
  ['no word', bold, 'a || b', 'a **||** b'],
  ['no word again', bold, 'a **||** b', 'a || b'],
  ['lines of a list', bold, '[[- a\n\n- [ ] b]]', '- **[[a**\n\n- [ ] **b]]**'],
  ['a bold word inside', bold, '[[a **b** c]]', '**[[a b c]]**'],
  ['a part of a bold text', bold, '[[a **b]] c**', '**[[a b c]]**'],
  ['two bold words', bold, '[[**a** and **b**]]', '**[[a and b]]**'],
  ['stars in code', bold, '[[a `2**3` b]]', '**[[a `2**3` b]]**'],
  ['a part of a code', bold, '`a [[b]]`', '**[[`a b`]]**'],
  ['stars that are not marks', italic, '[[2 * 3 * 4]]', '*[[2 * 3 * 4]]*'],
  ['two italic words', italic, '[[*a* and *b*]]', '*[[a and b]]*'],
  ['italic with a bold word', italic, '[[*a **b***]]', '[[a **b**]]'],
  ['a word of a bold text', bold, '**a [[b]] c**', 'a [[b]] c'],
  ['an italic word', bold, '*[[word]]*', '***[[word]]***'],
  ['italic', italic, '[[word]]', '*[[word]]*'],
  ['italic of a bold word', italic, '**[[word]]**', '***[[word]]***'],
  ['italic again', italic, '***[[word]]***', '**[[word]]**'],
  ['code', code, 'run [[ls]]', 'run `[[ls]]`'],
  ['code again', code, 'run `[[ls]]`', 'run [[ls]]'],
  ['code with a backtick', code, '[[a`b]]', '`` [[a`b]] ``'],
  ['lines of code', code, '[[a\nb]]', '```\n[[a\nb]]\n```'],
  ['a fence in the code', code, '[[```\nb]]', '````\n[[```\nb]]\n````'],
  ['an empty line of code', code, 'a\n||', 'a\n```\n||\n```'],
  ['a link', link, 'the [[docs]]', 'the [docs]([[https://]])'],
  ['an address', link, '[[https://a.com]]', '[||](https://a.com)'],
  ['a heading', heading, 'a ||title', '## a ||title'],
  ['a heading again', heading, '### a ||title', 'a ||title'],
  ['a list', list, '[[a\nb]]', '- [[a\n- b]]'],
  ['a list again', list, '[[- a\n- b]]', '[[a\nb]]'],
  ['a list before a text', list, '||a\nb', '- ||a\n\nb'],
  ['a list that goes on', list, '||a\n- b', '- ||a\n- b'],
  ['numbers', list, '1. ||a', '- ||a'],
  ['a checklist from a list', checklist, '  - ||a', '  - [ ] ||a'],
  ['a checklist again', checklist, '- [x] ||a', '||a'],
  ['a list from a checklist', list, '- [x] ||a', '- ||a'],
  ['an empty line', list, 'a\n\n||', 'a\n\n- ||'],
  ['a quote of two paragraphs', quote, '[[a\n\nb]]\nc', '> [[a\n> \n> b]]\n\nc'],
  ['a quote again', quote, '[[> a\n>\n>b]]', '[[a\n\nb]]'],
  ['a selection that ends with its line', list, '[[a\n]]b', '- [[a\n]]\nb'],
])('writes %s', (_, action, before, after) => {
  expect(run(action, before)).toBe(after)
})

it('toolbar_table: a table stands apart from the text around it', () => {
  const lines = '| [[Name]] | Description |\n| --- | --- |\n|  |  |'
  expect(run(table, '||')).toBe(lines)
  expect(run(table, 'a||\nb')).toBe(`a\n\n${lines}\n\nb`)
  expect(run(table, 'a\n||\nb')).toBe(`a\n\n${lines}\n\nb`)
  expect(run(table, 'a\n\n||\n\nb')).toBe(`a\n\n${lines}\n\nb`)
})

/** What GitHub makes of the text that an action writes. */
function shown(action: Action, before: string) {
  const text = run(action, before).replace(/\[\[|\]\]|\|\|/g, '')
  return render(<Preview text={text} live={null} onShow={() => {}} />).container
}

it.each<[string, Action, string, string, number]>([
  ['Heading', heading, 'a\n||b\nc', 'h2', 1],
  ['Bold', bold, '[[a\n\n- b]]', 'strong', 2],
  ['Italic', italic, 'x[[y]]z', 'em', 1],
  ['List', list, 'a\n[[b\nc]]\nd', 'ul > li', 2],
  ['Checklist', checklist, '[[a\nb]]', 'li > input[type=checkbox]', 2],
  ['Table', table, 'a||\nb', 'table', 1],
  ['Link', link, '[[a]]', '[title="https://"]', 1],
  ['Quote', quote, '[[a\n\nb]]\nc', 'blockquote > p', 2],
  ['Code', code, 'a\n[[b\nc]]\nd', 'pre > code', 1],
  ['Insert diagram', insertDiagram, 'a||\nb', 'p', 3],
])('GitHub reads what %s writes', (_, action, before, selector, count) => {
  expect(shown(action, before).querySelectorAll(selector)).toHaveLength(count)
})

it('leaves the line after a list out of it', () => {
  const items = [...shown(list, 'a\n[[b\nc]]\nd').querySelectorAll('li')]

  expect(items.map((item) => item.textContent)).toEqual(['b', 'c'])
})
