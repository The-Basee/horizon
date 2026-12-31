import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { benchmarkNames } from '../../benchmarks/layout.ts'

type Color = [number, number, number]

const number = (element: Element, name: string) => Number(element.getAttribute(name) ?? 0)
const rgb = (hex: string): Color =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Color
const over = (top: Color, opacity: number, under: Color) =>
  top.map((value, index) => value * opacity + (under[index] ?? 0) * (1 - opacity)) as Color
const light = (color: Color) => {
  const [r, g, b] = color.map((value) => {
    const part = value / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  }) as Color
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: Color, b: Color) => {
  const [low = 0, high = 0] = [light(a), light(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

/** What a shape paints at a height: a gradient goes from its top to its bottom. */
function fillAt(page: Document, rect: Element, y: number): [Color, number] {
  const fill = rect.getAttribute('fill') ?? ''
  const id = fill.match(/^url\(#(.+)\)$/)?.[1]
  if (!id) return [rgb(fill), Number(rect.getAttribute('fill-opacity') ?? 1)]
  const [from, to] = [...page.querySelectorAll(`[id="${id}"] stop`)]
  if (!from || !to) throw new Error(`no colours for ${id}`)
  const part = (y - number(rect, 'y')) / number(rect, 'height')
  const [first, last] = [number(from, 'stop-opacity'), number(to, 'stop-opacity')]
  return [rgb(from.getAttribute('stop-color') ?? ''), first + (last - first) * part]
}

/** The texts of a picture with their contrast on what is painted under them. */
function contrasts(svg: string): [string, number][] {
  const page = new DOMParser().parseFromString(svg, 'image/svg+xml')
  let under: Element[] = []
  const result: [string, number][] = []
  for (const element of page.querySelectorAll('rect, text')) {
    // a shadow only makes what is under it darker
    if (element.tagName === 'rect') {
      if (!element.hasAttribute('filter')) under = [...under, element]
      continue
    }
    // the top of the letters, where the gradients are the lightest
    const [x, y] = [
      number(element, 'x'),
      number(element, 'y') - number(element, 'font-size') * 0.75,
    ]
    const behind = under
      .filter((rect) => {
        const [left, top] = [number(rect, 'x'), number(rect, 'y')]
        const isAcross = x >= left && x <= left + number(rect, 'width')
        return isAcross && y >= top && y <= top + number(rect, 'height')
      })
      .reduce<Color>((color, rect) => over(...fillAt(page, rect, y), color), [0, 0, 0])
    const color = over(
      rgb(element.getAttribute('fill') ?? ''),
      number(element, 'fill-opacity'),
      behind,
    )
    result.push([element.textContent ?? '', contrast(color, behind)])
  }
  return result
}

it.each(benchmarkNames)('every text of %s passes 4.5:1 in dark', (name) => {
  const svg = readFileSync(join(process.cwd(), `benchmarks/pictures/${name}.dark.svg`), 'utf8')

  const texts = contrasts(svg)

  expect(texts.length).toBeGreaterThan(0)
  expect(texts.filter(([, ratio]) => ratio < 4.5)).toEqual([])
})
