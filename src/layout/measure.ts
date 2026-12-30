import type { Component, Diagram, ItemId } from '@/ipc'
import type tokensFile from '../../docs/design/tokens.json'
import type { TextLines } from './types.ts'
import { balance, cutToWidth, type Measure, wrap } from './wrap.ts'

export type Tokens = Pick<typeof tokensFile, 'card' | 'group' | 'spacing' | 'text'>

export type TextPart = 'name' | 'subtitle' | 'title' | 'label'

/** The only thing the layout needs from a canvas, in the worker and in Node. */
export type TextContext = { font: string; measureText: (text: string) => { width: number } }

export type Size = { w: number; h: number }

export type Sizes = {
  boxes: Map<ItemId, Size>
  titles: Map<ItemId, Size>
  labels: Map<ItemId, Size & { lines: string[] }>
  text: Record<ItemId, TextLines>
}

/** A long title makes its frame wider up to here, then is cut. */
const TITLE_WIDTH = 320
/** A longer label takes two lines. */
const LABEL_WIDTH = 120
/** The icon before the title of a group. The drawing needs the same values. */
export const GROUP_ICON = 16
export const GROUP_ICON_GAP = 6

export function styleOf(part: TextPart, { text }: Tokens) {
  return part === 'name' ? text.bodyStrong : text.caption
}

/** `families` in the order of preference, as in CSS. */
export function textMeasure(context: TextContext, families: string[], tokens: Tokens) {
  const fonts = [...families.map((family) => `"${family}"`), 'sans-serif'].join(', ')
  const known = new Map<string, number>()
  return (text: string, part: TextPart): number => {
    const { size, weight } = styleOf(part, tokens)
    const font = `${weight} ${size}px ${fonts}`
    const key = `${weight} ${size} ${text}`
    let width = known.get(key)
    if (width === undefined) {
      context.font = font
      width = context.measureText(text).width
      known.set(key, width)
    }
    return width
  }
}

export type MeasureText = ReturnType<typeof textMeasure>

/** The size of everything that holds a text, and where its lines break. */
export function measureDiagram(diagram: Diagram, measure: MeasureText, tokens: Tokens): Sizes {
  const sizes: Sizes = { boxes: new Map(), titles: new Map(), labels: new Map(), text: {} }
  const as =
    (part: TextPart): Measure =>
    (text) =>
      measure(text, part)

  for (const component of diagram.components ?? []) {
    const width = textWidth(tokens)
    const name = wrap(component.name, { width, maxLines: 2, measure: as('name') })
    const subtitle = wrap(component.subtitle ?? '', {
      width,
      maxLines: 1,
      measure: as('subtitle'),
    })
    const text = {
      name: name.lines,
      subtitle: subtitle.lines,
      cut: name.cut || subtitle.cut,
    }
    sizes.text[component.id] = text
    sizes.boxes.set(component.id, boxSize(component, text, tokens))
  }
  for (const group of diagram.groups ?? []) {
    const name = cutToWidth(group.name.trim(), TITLE_WIDTH, as('title'))
    const icon = group.icon ? GROUP_ICON + GROUP_ICON_GAP : 0
    sizes.text[group.id] = { name: [name], subtitle: [], cut: name !== group.name.trim() }
    sizes.titles.set(group.id, {
      w: Math.ceil(measure(name, 'title')) + icon,
      h: styleOf('title', tokens).line,
    })
  }
  for (const { id, label } of diagram.connections ?? []) {
    if (!label?.trim()) continue
    const lines = balance(label, LABEL_WIDTH, as('label'))
    const { labelPaddingX, labelPaddingY } = tokens.spacing
    sizes.labels.set(id, {
      w: Math.ceil(Math.max(...lines.map(as('label')))) + 2 * labelPaddingX,
      h: lines.length * styleOf('label', tokens).line + 2 * labelPaddingY,
      lines,
    })
  }
  return sizes
}

/** The width of the text in a card, and of an illustration. The drawing needs the same value. */
export function textWidth({ card }: Tokens): number {
  return card.width - 2 * card.padding - card.iconWell - card.gap
}

function boxSize({ form = 'card' }: Component, text: TextLines, tokens: Tokens): Size {
  const { card } = tokens
  const lines =
    text.name.length * styleOf('name', tokens).line +
    text.subtitle.length * styleOf('subtitle', tokens).line
  switch (form) {
    case 'card':
      return { w: card.width, h: Math.max(card.height, 2 * card.padding + lines) }
    // the picture, then the text under it: the design has no size for these two yet (E1.1)
    case 'icon':
      return { w: textWidth(tokens), h: card.iconWell + card.gap + lines }
    case 'illustration':
      return { w: textWidth(tokens), h: textWidth(tokens) + card.gap + lines }
    default:
      return form satisfies never
  }
}
