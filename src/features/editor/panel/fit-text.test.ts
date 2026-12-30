import { expect, it } from 'vitest'
import { fitText, lengthOf } from './fit-text'

it('counts an emoji and an accented letter as one character', () => {
  expect(lengthOf('👩‍💻e\u0301')).toBe(2)
})

it('replaces line ends with spaces', () => {
  expect(fitText('one\ntwo', 7, 80)).toEqual({ text: 'one two', caret: 7 })
})

it('keeps a text that has exactly the limit', () => {
  expect(fitText('abcd', 4, 4)).toEqual({ text: 'abcd', caret: 4 })
})

it('cuts what was pasted, and not the text after it', () => {
  // "XYZ" was pasted in the middle of "abcd"
  expect(fitText('abXYZcd', 5, 5)).toEqual({ text: 'abXcd', caret: 3 })
})

it('never cuts an emoji in two', () => {
  expect(fitText('ab👩‍💻👩‍💻', 12, 3).text).toBe('ab👩‍💻')
})
