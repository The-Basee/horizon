import type { Connection } from '@/ipc'
import { LIMITS } from '@/lib/text-limits'

export type Kind = NonNullable<Connection['kind']>
/** One name of a line, with the group written before it. */
export type Item = { name: string; subtitle: string | null; group: string | null }
/** `A, B > C ~> D: label`: `links[0]` is between `steps[0]` and `steps[1]`. The label is for each of them. */
export type Line = { steps: Item[][]; links: Kind[]; label: string | null }
/** Counted from 1. */
export type Problem = { line: number; column: number; message: string }

const LINK = /^(?:<>|~>|->|>)/
const KINDS: Record<string, Kind> = {
  '>': 'request',
  '->': 'request',
  '~>': 'async',
  '<>': 'two_way',
}
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

class LineError extends Error {
  at: number
  constructor(at: number, message: string) {
    super(message)
    this.at = at
  }
}

/** Reads every line, or says where the first problem is. Empty lines and those that start with `#` are left out. */
export function parse(text: string): { lines: Line[] } | { problem: Problem } {
  const lines: Line[] = []
  for (const [index, source] of text.split(/\r?\n/).entries()) {
    if (!source.trim() || source.trimStart().startsWith('#')) continue
    try {
      lines.push(parseLine(source))
    } catch (error) {
      if (!(error instanceof LineError)) throw error
      return { problem: { line: index + 1, column: error.at + 1, message: error.message } }
    }
  }
  return { lines }
}

function parseLine(source: string): Line {
  let step: Item[] = []
  const line: Line = { steps: [step], links: [], label: null }
  let at = 0
  while (true) {
    const { item, end } = readItem(source, at)
    step.push(item)
    const rest = source.slice(end)
    const link = rest.match(LINK)?.[0]
    if (rest === '') return line
    if (rest.startsWith(':')) {
      if (line.links.length === 0) throw new LineError(end, 'Only a connection has a label')
      line.label = checked(rest.slice(1).trim(), 'label', end + 1) || null
      return line
    }
    if (rest.startsWith(',')) {
      at = end + 1
      continue
    }
    line.links.push(link ? (KINDS[link] ?? 'request') : 'relation')
    step = []
    line.steps.push(step)
    at = end + (link?.length ?? 1)
  }
}

/** `Group / name | subtitle`, from `start` to the symbol after it. */
function readItem(source: string, start: number): { item: Item; end: number } {
  let { text: name, at, end } = readText(source, start, true)
  let group: string | null = null
  if (source[end] === '/') {
    group = checked(needed(name, at, 'the group'), 'name', at)
    ;({ text: name, at, end } = readText(source, end + 1, true))
    if (source[end] === '/') throw new LineError(end, 'Only one group can be before a name')
  }
  checked(needed(name, at, 'a name'), 'name', at)
  if (source[end] !== '|') return { item: { name, subtitle: null, group }, end }
  const subtitle = readText(source, end + 1, false)
  checked(subtitle.text, 'subtitle', subtitle.at)
  return { item: { name, subtitle: subtitle.text || null, group }, end: subtitle.end }
}

/** A text up to the next symbol, or between quotes. `at` is where it starts, for a problem. */
function readText(source: string, start: number, isName: boolean) {
  const at = start + (source.slice(start).match(/^\s*/)?.[0].length ?? 0)
  if (source[at] === '"') {
    const close = source.indexOf('"', at + 1)
    if (close < 0) throw new LineError(at, 'These quotes are not closed')
    const end = close + 1 + (source.slice(close + 1).match(/^\s*/)?.[0].length ?? 0)
    // the space before a dash is a part of its symbol
    if (end < source.length && !isSymbol(source, end, isName))
      throw new LineError(end, 'A symbol is missing after the quotes')
    return { text: source.slice(at + 1, close).trim(), at, end }
  }
  let end = at
  while (end < source.length && !isSymbol(source, end, isName)) end++
  if (source[end] === '<' && source[end + 1] !== '>')
    throw new LineError(end, 'Write the connection from left to right, with >')
  if (isName === false && source[end] === '|')
    throw new LineError(end, 'A component has one subtitle')
  return { text: source.slice(at, end).trim(), at, end }
}

function isSymbol(source: string, at: number, isName: boolean): boolean {
  const letter = source[at] ?? ''
  if (',:|<'.includes(letter) || (letter === '/' && isName)) return true
  if (LINK.test(source.slice(at))) return true
  // with a space on both sides, so that a name can have a dash
  return letter === '-' && /\s/.test(source[at - 1] ?? '') && /\s/.test(source[at + 1] ?? '')
}

function needed(text: string, at: number, what: string): string {
  if (!text) throw new LineError(at, `Write ${what} here`)
  return text
}

function checked(text: string, part: keyof typeof LIMITS, at: number): string {
  const length = [...graphemes.segment(text)].length
  if (length > LIMITS[part])
    throw new LineError(
      at,
      `This ${part} has ${length} characters, and ${LIMITS[part]} is the most`,
    )
  return text
}
