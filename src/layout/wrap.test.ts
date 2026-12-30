import { describe, expect, it } from 'vitest'
import { balance, cutToWidth, wrap } from './wrap'

/** Every character is 10 pixels wide. */
const measure = (text: string) => [...text].length * 10
const inTwoLines = (text: string, width: number) => wrap(text, { width, maxLines: 2, measure })

describe('wrap', () => {
  it('keeps a short text on one line', () => {
    expect(inTwoLines('Orders', 60)).toEqual({ lines: ['Orders'], cut: false })
  })

  it('breaks between words, in two lines', () => {
    expect(inTwoLines('Orders service', 80)).toEqual({ lines: ['Orders', 'service'], cut: false })
  })

  it('ends the second line with … when there is more', () => {
    expect(inTwoLines('Orders service of the shop', 80)).toEqual({
      lines: ['Orders', 'service…'],
      cut: true,
    })
  })

  it('cuts a word that is longer than the line', () => {
    expect(inTwoLines('Supercalifragilistic', 80)).toEqual({ lines: ['Superca…'], cut: true })
    expect(inTwoLines('My supercalifragilistic', 80)).toEqual({
      lines: ['My', 'superca…'],
      cut: true,
    })
  })

  it('has no line for an empty text', () => {
    expect(inTwoLines('  ', 80)).toEqual({ lines: [], cut: false })
  })
})

describe('cutToWidth', () => {
  it('never cuts in the middle of a character made of several', () => {
    const family = '👨‍👩‍👧'

    expect(cutToWidth(`a${family}b`, 60, measure)).toBe(`a${family}b`.slice(0, 1).concat('…'))
    expect(cutToWidth(`a${family}bcd`, 75, measure)).toBe(`a${family}…`)
  })

  it('leaves only … when nothing fits', () => {
    expect(cutToWidth('Orders', 5, measure)).toBe('…')
  })
})

describe('balance', () => {
  it('breaks a long label where the longest line is the shortest', () => {
    expect(balance('Question and their passages', 100, measure)).toEqual([
      'Question and',
      'their passages',
    ])
  })

  it('never cuts a label, even one long word', () => {
    expect(balance('Supercalifragilistic', 100, measure)).toEqual(['Supercalifragilistic'])
  })
})
