import { expect, it } from 'vitest'
import { linksOf, linkTo, withNewNames } from './links'

const diagram = (...names: string[]) => ({
  components: names.map((name, index) => ({ id: `id${index}`, name })),
})

it('writes a name as the table does, whatever is in it', () => {
  // the same name as in the test of table.rs
  const link = linkTo({ id: 'x', name: 'a|b <img src=x> [c](d) *e* `f` \\' })
  expect(link).toBe(String.raw`[a\|b \<img src=x\> \[c\](d) \*e\* \`f\` \\](#c-x)`)
  expect(linksOf(`See ${link}.`)).toMatchObject([{ id: 'x', from: 4, to: 4 + link.length }])
})

it('finds the links of the text and of the table, and none in a block of code', () => {
  const text = [
    '[API](#c-id0) and [a page](https://a.b/#c-id0)',
    '```\n[API](#c-id0)\n```',
    '`[API](#c-id0)`',
    '| Name |\n|---|\n| [Store](#c-id1) |',
  ].join('\n\n')
  expect(linksOf(text).map(({ id }) => id)).toEqual(['id0', 'id1'])
})

it('rename_updates_equal_text', () => {
  const text = '[API](#c-id0), [the *API*](#c-id0), [API](#c-id1) API\r\n[API](#c-id0)'
  expect(withNewNames(text, diagram('API', 'Store'), diagram('My [API]', 'Store'))).toBe(
    '[My \\[API\\]](#c-id0), [the *API*](#c-id0), [API](#c-id1) API\r\n[My \\[API\\]](#c-id0)',
  )
  // and back, as after Undo
  const renamed = withNewNames('[A|B](#c-id0)', diagram('A|B'), diagram('C'))
  expect(withNewNames(renamed, diagram('C'), diagram('A|B'))).toBe('[A\\|B](#c-id0)')
})

it('leaves the text when nothing was renamed', () => {
  const text = '[API](#c-id0) [Gone](#c-other)'
  expect(withNewNames(text, diagram('API'), diagram('API', 'Store'))).toBe(text)
  expect(withNewNames(text, diagram('API'), {})).toBe(text)
})
