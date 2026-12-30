import { expect, it } from 'vitest'
import { difference, lineEndOf } from './line-ends'

it('knows how the lines of a file end', () => {
  expect(lineEndOf('a')).toBe('\n')
  expect(lineEndOf('a\nb\n')).toBe('\n')
  expect(lineEndOf('a\r\nb\r\n')).toBe('\r\n')
  for (const text of ['a\r\nb\n', '\na\r\n', 'a\rb', 'a\r\nb\r']) {
    expect(lineEndOf(text)).toBe('mixed')
  }
})

it.each([
  ['one two', 'one three two'],
  ['aaa', 'aa'],
  ['', 'a'],
  ['a', ''],
  ['abc', 'xyz'],
])('makes %j into %j with one change', (old, next) => {
  const { from, to, insert } = difference(old, next)

  expect(old.slice(0, from) + insert + old.slice(to)).toBe(next)
})

it('leaves alone what is the same on both sides', () => {
  expect(difference('one two', 'one, two')).toEqual({ from: 3, to: 3, insert: ',' })
})
