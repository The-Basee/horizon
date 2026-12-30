import { type Action, type Change, type Edit, isBlank, linesOf, moved, type Range } from './edit'

/** What a line starts with before its own text: marks inside a list or a heading go after it. */
const LINE_START = /^\s*(?:(?:#{1,6}|[-*+](?: \[[ xX]\])?|\d+[.)])\s+|>\s?)*/

type Piece = Range & { line: Range }

/** The selected text of each line, without its marks and the spaces around it: Markdown wants marks close to a word. */
function pieces(text: string, selection: Range): Piece[] {
  return linesOf(text, selection).flatMap((line) => {
    const start = line.from + (LINE_START.exec(text.slice(line.from, line.to))?.[0].length ?? 0)
    let from = Math.max(selection.from, start)
    let to = Math.min(selection.to, line.to)
    while (from < to && /\s/.test(text.charAt(from))) from++
    while (from < to && /\s/.test(text.charAt(to - 1))) to--
    return from < to ? [{ from, to, line: { from: start, to: line.to } }] : []
  })
}

/** How many times `mark` is there from `place`, going up or down. */
function count(text: string, mark: string, place: number, step: 1 | -1): number {
  let at = step === 1 ? place : place - 1
  let found = 0
  while (text.charAt(at) === mark) {
    found++
    at += step
  }
  return found
}

/** Where a pattern is in a line. */
const find = (text: string, line: Range, pattern: RegExp): Range[] =>
  [...text.slice(line.from, line.to).matchAll(pattern)].map(({ 0: found, index }) => ({
    from: line.from + index,
    to: line.from + index + found.length,
  }))

const codeOf = (text: string, line: Range) => find(text, line, /(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)/g)

type Span = { open: Range; close: Range }

/** The bold or the italic parts of a line, by their marks. */
function spansOf(text: string, line: Range, has: (marks: number) => boolean): Span[] {
  const codes = codeOf(text, line)
  const spans: Span[] = []
  let open: Range | null = null
  for (const run of find(text, line, /\*+/g)) {
    const isInCode = codes.some(({ from, to }) => from < run.from && run.to < to)
    if (!has(run.to - run.from) || isInCode || text.charAt(run.from - 1) === '\\') continue
    // a mark with a space on its inner side is a star, as in 2 * 3
    if (open && run.from > line.from && /\S/.test(text.charAt(run.from - 1))) {
      spans.push({ open, close: run })
      open = null
    } else if (!open && run.to < line.to && /\S/.test(text.charAt(run.to))) open = run
  }
  return spans
}

type Part = { isOn: boolean; on: Change[]; off: Change[]; inner: Range }

const remove = (from: number, size: number): Change => ({ from, to: from + size, insert: '' })

/** Both edits of one piece, and the words between its marks. */
function partOf(text: string, piece: Piece, size: 1 | 2, has: (marks: number) => boolean): Part {
  // marks inside code are a part of the code
  const code = codeOf(text, piece.line)
  const from = code.find((one) => one.from < piece.from && piece.from < one.to)?.from ?? piece.from
  const to = code.find((one) => one.from < piece.to && piece.to < one.to)?.to ?? piece.to
  const spans = spansOf(text, piece.line, has).filter(
    ({ open, close }) => open.from < to && close.to > from,
  )
  const [first, last] = [spans[0], spans.at(-1)]
  const isOn = spans.some(({ open, close }) => open.from <= from && to <= close.to)
  const mark = '*'.repeat(size)
  const off = spans.flatMap(({ open, close }) => [
    remove(open.from, size),
    remove(close.to - size, size),
  ])
  // a part that is marked at one end keeps this mark
  const start = first && first.open.from <= from ? first.open : null
  const end = last && last.close.to >= to ? last.close : null
  const on = [
    ...(start ? [] : [{ from, to: from, insert: mark }]),
    ...off.slice(start ? 1 : 0, end ? -1 : undefined),
    ...(end ? [] : [{ from: to, to, insert: mark }]),
  ]
  // the outer mark is this one: what is left of it belongs to the words, as in *a **b***
  const inside = { from: start ? start.from + size : from, to: end ? end.to - size : to }
  const inner = isOn ? { from: Math.max(from, inside.from), to: Math.min(to, inside.to) } : inside
  return { isOn, on: isOn ? [] : on, off, inner }
}

/** Puts marks around the selection, or takes them away when it has them. `*` once is italic, twice is bold. */
function toggle(size: 1 | 2): Action {
  const has = (marks: number) => (size === 2 ? marks >= 2 : marks % 2 === 1)
  return (text, selection) => {
    const parts = pieces(text, selection).map((piece) => partOf(text, piece, size, has))
    const [first, last] = [parts[0], parts.at(-1)]
    if (!first || !last) return toggleEmpty(text, selection.from, size, has)
    const isOn = parts.every((part) => part.isOn)
    const changes = parts.flatMap(({ on, off }) => (isOn ? off : on))
    return {
      changes,
      selection: {
        from: moved(changes, first.inner.from, 'before'),
        to: moved(changes, last.inner.to, 'after'),
      },
    }
  }
}

/** No word: the marks go around the cursor, for what is typed next. */
function toggleEmpty(text: string, at: number, size: 1 | 2, has: (marks: number) => boolean): Edit {
  if (has(Math.min(count(text, '*', at, -1), count(text, '*', at, 1)))) {
    return {
      changes: [remove(at - size, size), remove(at, size)],
      selection: { from: at - size, to: at - size },
    }
  }
  return {
    changes: [{ from: at, to: at, insert: '*'.repeat(size * 2) }],
    selection: { from: at + size, to: at + size },
  }
}

export const bold = toggle(2)
export const italic = toggle(1)

const longest = (text: string) =>
  Math.max(0, ...[...text.matchAll(/`+/g)].map(([run]) => run.length))

/** A word as code, or lines as a block. */
export const code: Action = (text, selection) => {
  const lines = linesOf(text, selection)
  const first = lines[0] ?? selection
  const last = lines.at(-1) ?? first
  if (lines.length > 1 || isBlank(text, first)) {
    const fence = '`'.repeat(Math.max(3, longest(text.slice(first.from, last.to)) + 1))
    const start = first.from + fence.length + 1
    return {
      changes: [
        { from: first.from, to: first.from, insert: `${fence}\n` },
        { from: last.to, to: last.to, insert: `\n${fence}` },
      ],
      selection: { from: start, to: start + last.to - first.from },
    }
  }
  const { from, to } = pieces(text, selection)[0] ?? { from: selection.from, to: selection.from }
  if (count(text, '`', from, -1) === 1 && count(text, '`', to, 1) === 1) {
    return {
      changes: [
        { from: from - 1, to: from, insert: '' },
        { from: to, to: to + 1, insert: '' },
      ],
      selection: { from: from - 1, to: to - 1 },
    }
  }
  const size = longest(text.slice(from, to)) + 1
  const [marks, space] = ['`'.repeat(size), size > 1 ? ' ' : '']
  const start = from + size + space.length
  return {
    changes: [
      { from, to: from, insert: marks + space },
      { from: to, to, insert: space + marks },
    ],
    selection: { from: start, to: start + to - from },
  }
}

const ADDRESS = 'https://'

/** The selected words become the text of a link, and its address is selected. A selected address becomes the address. */
export const link: Action = (text, selection) => {
  const { from, to } = pieces(text, selection)[0] ?? { from: selection.from, to: selection.from }
  const words = text.slice(from, to)
  if (/^(https?:\/\/|mailto:)\S+$/.test(words)) {
    return {
      changes: [{ from, to, insert: `[](${words})` }],
      selection: { from: from + 1, to: from + 1 },
    }
  }
  const start = to + '[]('.length
  return {
    changes: [
      { from, to: from, insert: '[' },
      { from: to, to, insert: `](${ADDRESS})` },
    ],
    selection: { from: start, to: start + ADDRESS.length },
  }
}
