import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Component, Connection, Diagram, Group } from '@/ipc'
import type { Geometry } from '@/layout'
import { benchmarkNames, readBenchmark } from '../../benchmarks/layout.ts'
import reference from './__fixtures__/reference.json'
import { type Assets, iconOf } from './picture.tsx'
import { Scene } from './scene.tsx'
import { SceneFile } from './scene-file.tsx'
import { type ThemeName, themes } from './theme.ts'

const pictures = join(process.cwd(), 'benchmarks/pictures')
const themeNames = Object.keys(themes) as ThemeName[]
const DOT =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyMCAyMCI+PGNpcmNsZSBjeD0iMTAiIGN5PSIxMCIgcj0iOSIgZmlsbD0iIzYwYTVmYSIvPjwvc3ZnPg=='

const ICON = { light: DOT, background: 'none' } as const

type Drawing = { diagram: Diagram; geometry: Geometry; theme?: ThemeName; assets?: Assets }

/** The whole file, with one element on each line. */
function draw({ theme = 'dark', assets = {}, ...drawing }: Drawing): string {
  const { title, subtitle } = drawing.diagram
  const heading = { title: title ? [title] : [], subtitle: subtitle ? [subtitle] : [] }
  const picture = renderToStaticMarkup(<SceneFile {...drawing} {...{ theme, assets, heading }} />)
  return `${picture.replaceAll('><', '>\n<')}\n`
}

function parse(svg: string): Document {
  const page = new DOMParser().parseFromString(svg, 'image/svg+xml')
  expect(page.querySelector('parsererror')).toBeNull()
  return page
}

function textsOf(svg: string): string[] {
  return [...parse(svg).querySelectorAll('text')].map(({ textContent }) => textContent ?? '')
}

const box = { x: 0, y: 0, w: 184, h: 60 }

/** One component alone, on the lines its name and subtitle take. */
function one(component: Partial<Component>, rect = box): Drawing {
  const whole = { id: 'a', name: 'Orders', ...component }
  const subtitle = whole.subtitle ? [whole.subtitle] : []
  return {
    diagram: { components: [whole] },
    geometry: {
      revision: 1,
      bounds: rect,
      boxes: { a: rect },
      groups: {},
      routes: {},
      text: { a: { name: [whole.name], subtitle, cut: false } },
    },
  }
}

function savedBenchmark(name: string): Drawing {
  const geometry = JSON.parse(readFileSync(join(pictures, `${name}.geometry.json`), 'utf8'))
  return { diagram: readBenchmark(name), geometry }
}

describe.each(themeNames)('in %s', (theme) => {
  it('matches the reference picture of the design', async () => {
    const assets = Object.fromEntries(reference.diagram.components.map(({ id }) => [id, ICON]))

    const picture = draw({ ...reference, theme, assets })

    await expect(picture).toMatchFileSnapshot(join(pictures, `reference.${theme}.svg`))
  })

  it.each(benchmarkNames)('draws %s as its saved picture', async (name) => {
    const drawing = savedBenchmark(name)

    const picture = draw({ ...drawing, theme })

    await expect(picture).toMatchFileSnapshot(join(pictures, `${name}.${theme}.svg`))
  })
})

describe('the elements', () => {
  // what resvg draws and what cannot run code or load something
  const allowed: Record<string, string[]> = {
    svg: ['xmlns', 'viewBox', 'width', 'height'],
    title: [],
    desc: [],
    g: ['fill'],
    defs: [],
    linearGradient: ['id', 'x1', 'y1', 'x2', 'y2'],
    stop: ['offset', 'stop-color', 'stop-opacity'],
    filter: ['id', 'x', 'y', 'width', 'height'],
    feGaussianBlur: ['stdDeviation'],
    rect: [
      'x',
      'y',
      'width',
      'height',
      'rx',
      'fill',
      'fill-opacity',
      'filter',
      'stroke',
      'stroke-opacity',
      'stroke-width',
      'stroke-dasharray',
    ],
    path: ['d', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin'],
    image: ['x', 'y', 'width', 'height', 'href'],
    text: [
      'x',
      'y',
      'font-family',
      'font-size',
      'font-weight',
      'letter-spacing',
      'text-anchor',
      'fill',
      'fill-opacity',
    ],
  }

  it.each(benchmarkNames)('of %s are plain SVG, with every link inside', (name) => {
    const drawing = savedBenchmark(name)
    const icons = [...(drawing.diagram.components ?? []), ...(drawing.diagram.groups ?? [])]
    const assets = Object.fromEntries(icons.map(({ icon }) => [icon ?? '', ICON]))

    const page = parse(draw({ ...drawing, assets }))

    const ids = new Set([...page.querySelectorAll('[id]')].map(({ id }) => id))
    expect(page.querySelector('image')).not.toBeNull()
    for (const element of page.querySelectorAll('*'))
      for (const { name: attribute, value } of element.attributes) {
        expect(allowed[element.tagName], element.tagName).toContain(attribute)
        if (attribute === 'href') expect(value).toMatch(/^data:image\//)
        const link = value.match(/^url\(#(.+)\)$/)?.[1]
        if (link) expect(ids).toContain(link)
        else expect(value).not.toContain('url(')
      }
  })

  it('start their ids with the prefix of the picture', () => {
    const { diagram, geometry } = one({})
    const ids = (idPrefix: string) => {
      const scene = (
        <svg xmlns="http://www.w3.org/2000/svg">
          <title>Two pictures</title>
          <Scene {...{ diagram, geometry, idPrefix }} theme="dark" assets={{}} />
        </svg>
      )
      return [...parse(renderToStaticMarkup(scene)).querySelectorAll('[id]')].map(({ id }) => id)
    }

    expect(ids('one').length).toBeGreaterThan(0)
    expect(ids('one').filter((id) => ids('two').includes(id))).toEqual([])
  })
})

describe('a component', () => {
  it('writes &, < and quotes as text', () => {
    const name = `<script>"R&D" 'x'</script>`

    const svg = draw(one({ name }))

    expect(textsOf(svg)).toContain(name)
    expect(parse(svg).querySelector('script')).toBeNull()
  })

  it.each([
    ['is missing', {}],
    ['is a link', { go: { ...ICON, light: 'https://example.com/go.svg' } }],
  ])('shows the first letter of its name when its icon %s', (_, assets) => {
    const svg = draw({ ...one({ icon: 'go' }), assets })

    expect(textsOf(svg)).toEqual(['O', 'Orders'])
    expect(parse(svg).querySelector('image')).toBeNull()
  })

  it.each([
    ['card', 36, 20],
    ['icon', 36, 27],
    ['illustration', 112, 84],
  ] as const)(
    'of the form %s has a light square behind an icon that needs one',
    (form, side, size) => {
      const drawing = one({ form, icon: 'go' }, { x: 0, y: 0, w: 184, h: 144 })
      const squares = (background: 'none' | 'light') => {
        const page = parse(draw({ ...drawing, assets: { go: { ...ICON, background } } }))
        expect(page.querySelectorAll('image')).toHaveLength(1)
        return [...page.querySelectorAll(`rect[fill="${themes.dark.iconSquare.color}"]`)].map(
          (square) => [
            Number(square.getAttribute('width')),
            Number(page.querySelector('image')?.getAttribute('width')),
          ],
        )
      }

      expect(squares('none')).toEqual([])
      expect(squares('light')).toEqual([[side, size]])
    },
  )

  it('has its name in the middle without a subtitle', () => {
    const nameY = (svg: string) =>
      [...parse(svg).querySelectorAll('text')]
        .find(({ textContent }) => textContent === 'Orders')
        ?.getAttribute('y')

    // the middle of the card is at 30, and the baseline of 13 px is 4.73 lower
    expect(nameY(draw(one({})))).toBe('34.73')
    expect(nameY(draw(one({ subtitle: 'Go' })))).toBe('26.73')
  })

  it.each([
    ['icon', 36],
    ['illustration', 112],
  ] as const)('of the form %s has its picture above its name, without a box', (form, size) => {
    const drawing = one({ form, icon: 'go' }, { x: 0, y: 0, w: 112, h: size + 32 })

    const page = parse(draw({ ...drawing, assets: { go: ICON } }))

    const image = page.querySelector('image')
    expect([image?.getAttribute('width'), image?.getAttribute('y')]).toEqual([`${size}`, '0'])
    expect(Number(page.querySelector('text')?.getAttribute('y'))).toBeGreaterThan(size)
    // only the background
    expect(page.querySelectorAll('rect')).toHaveLength(1)
  })

  it('is left out while the geometry does not have it', () => {
    const { diagram, geometry } = one({})
    const components = [...(diagram.components ?? []), { id: 'new', name: 'New' }]

    expect(textsOf(draw({ diagram: { components }, geometry }))).toEqual(['O', 'Orders'])
  })
})

describe('the icon of a theme', () => {
  const [light, dark] = ['data:image/svg+xml,light', 'data:image/svg+xml,dark']

  it('is the dark picture on the dark theme when there is one', () => {
    const both = { a: { light, dark, background: 'none' } } as const
    const single = { a: { light, dark: null, background: 'none' } } as const

    expect(iconOf(both, 'a', { scheme: 'dark' })?.href).toBe(dark)
    expect(iconOf(both, 'a', { scheme: 'light' })?.href).toBe(light)
    expect(iconOf(single, 'a', { scheme: 'dark' })?.href).toBe(light)
  })

  it.each([
    ['none', false, false],
    ['light', true, false],
    ['dark', false, true],
  ] as const)('with the background %s', (background, onDark, onLight) => {
    const assets = { a: { light, background } }

    expect(iconOf(assets, 'a', { scheme: 'dark' })?.hasSquare).toBe(onDark)
    expect(iconOf(assets, 'a', { scheme: 'light' })?.hasSquare).toBe(onLight)
  })
})

describe('a right-to-left text', () => {
  it('is one isolated text, so that its letters join and Latin words keep their place', () => {
    const texts = textsOf(draw(one({ name: 'قاعدة PostgreSQL 16', subtitle: 'Main database' })))

    expect(texts).toContain('\u2067قاعدة PostgreSQL 16\u2069')
    expect(texts).toContain('Main database')
  })

  it('has no space added between its letters', () => {
    const title = (text: string) => {
      const { diagram, geometry } = one({})
      const page = parse(draw({ diagram: { ...diagram, title: text }, geometry }))
      return [...page.querySelectorAll('text')].at(-1)
    }

    expect(title('Clinic')?.getAttribute('letter-spacing')).toBe('-0.48')
    expect(title('عيادة')?.hasAttribute('letter-spacing')).toBe(false)
  })
})

describe('a dashed arrow', () => {
  it('starts its line at the head, so that a dash always touches it', () => {
    const { diagram, geometry } = one({})
    const route = {
      points: [
        { x: 200, y: 30 },
        { x: 300, y: 30 },
      ],
    }
    const line = (kind: Connection['kind']) =>
      parse(
        draw({
          diagram: { ...diagram, connections: [{ id: 'ab', from: 'a', to: 'b', kind }] },
          geometry: { ...geometry, routes: { ab: route } },
        }),
      )
        .querySelector('path')
        ?.getAttribute('d')

    expect(line('async')).toBe('M298 30L200 30')
    expect(line('request')).toBe('M200 30L298 30')
  })
})

describe('the order', () => {
  it('is frames from outside to inside, arrows, labels, components, title', () => {
    const groups: Group[] = [
      { id: 'in', name: 'Inside', group: 'out' },
      { id: 'out', name: 'Outside' },
    ]
    const connections: Connection[] = [{ id: 'aa', from: 'a', to: 'a', label: 'Again' }]
    const { diagram, geometry } = one({})
    const place = { frame: box, title: { x: 0, y: 0, w: 9, h: 9 } }
    const text = (name: string) => ({ name: [name], subtitle: [], cut: false })
    const route = {
      points: [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
      ],
      label: { rect: box, lines: ['Again'] },
    }

    const svg = draw({
      diagram: { ...diagram, title: 'Shop', groups, connections },
      geometry: {
        ...geometry,
        groups: { in: place, out: place },
        routes: { aa: route },
        text: { ...geometry.text, in: text('Inside'), out: text('Outside') },
      },
    })

    expect(textsOf(svg)).toEqual(['Outside', 'Inside', 'Again', 'O', 'Orders', 'Shop'])
    expect(svg.indexOf('Inside')).toBeLessThan(svg.indexOf('<path'))
    expect(svg.lastIndexOf('<path')).toBeLessThan(svg.indexOf('Again'))
  })
})

describe('around the diagram', () => {
  const { diagram, geometry } = one({})
  const connections: Connection[] = [
    { id: '1', from: 'a', to: 'a' },
    { id: '2', from: 'a', to: 'a', kind: 'async' },
    { id: '3', from: 'a', to: 'a', kind: 'async' },
  ]
  const height = (svg: string) => Number(parse(svg).documentElement.getAttribute('height'))

  it('legend_lists_used_kinds, only when the person asked for it, under the diagram', () => {
    const withLegend = draw({ diagram: { ...diagram, connections, show_legend: true }, geometry })
    const without = draw({ diagram: { ...diagram, connections }, geometry })

    expect(textsOf(withLegend)).toEqual(['O', 'Orders', 'Request', 'Async / event'])
    expect(textsOf(without)).toEqual(['O', 'Orders'])
    expect(height(withLegend) - height(without)).toBe(64)
    const [first] = [...parse(withLegend).querySelectorAll('text')].slice(-2)
    expect(Number(first?.getAttribute('y'))).toBeGreaterThan(box.h + 24)
  })

  it('keeps no space for a title or a legend that is not there', () => {
    // only the margin of 32
    expect(height(draw({ diagram: { ...diagram, show_legend: true }, geometry }))).toBe(124)
  })
})
