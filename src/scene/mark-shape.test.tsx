import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { Mark } from '@/ipc'
import type { Geometry } from '@/layout'
import { drawnPicture } from '@/lib/drawn-picture'
import { cornersOf, markArrowPath, pencilPath } from './mark-path.ts'
import { SceneFile } from './scene-file.tsx'

// jsdom has a real canvas, and its widths come from the fonts of the computer
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

const at = (x: number, y: number) => ({ x, y })
const MARKS: Mark[] = [
  {
    id: 'a',
    color: 'blue',
    shape: {
      type: 'arrow',
      line: 'curved',
      start: at(-300, 0),
      bend: at(-250, -90),
      end: at(0, 0),
    },
  },
  { id: 'b', color: 'slate', shape: { type: 'text', at: at(400, 500), text: 'Peak\nمرحبا' } },
  {
    id: 'c',
    color: 'red',
    shape: { type: 'pencil', points: [at(10, 10), at(20, 30), at(40, 20)] },
  },
]
const EMPTY: Geometry = {
  revision: 1,
  bounds: { x: 0, y: 0, w: 0, h: 0 },
  boxes: {},
  groups: {},
  routes: {},
  text: {},
}

it('puts the drawing in the exported file, which is large enough for it', () => {
  const geometry = { ...EMPTY, bounds: { x: 0, y: 0, w: 184, h: 60 } }
  const picture = drawnPicture({ diagram: {}, geometry }, MARKS)
  const svg = renderToStaticMarkup(<SceneFile {...picture} theme="dark" assets={{}} />)

  const page = new DOMParser().parseFromString(svg, 'image/svg+xml')
  expect(page.querySelectorAll('path[stroke-linecap=round]')).toHaveLength(2)
  expect([...page.querySelectorAll('text')].map(({ textContent }) => textContent)[0]).toBe('Peak')
  const [x = 0, y = 0, w = 0, h = 0] = (page.documentElement.getAttribute('viewBox') ?? '')
    .split(' ')
    .map(Number)
  expect(x).toBeLessThan(-300)
  expect(y).toBeLessThan(-90)
  expect(x + w).toBeGreaterThan(400)
  expect(y + h).toBeGreaterThan(548)
})

it('takes the space of the drawing alone when there is no component', () => {
  const text = MARKS.slice(1, 2)
  expect(drawnPicture({ diagram: {}, geometry: EMPTY }, text).geometry.bounds).toMatchObject({
    x: 400,
    y: 500,
    h: 48,
  })
  expect(drawnPicture({ diagram: {}, geometry: EMPTY }, []).geometry.bounds).toEqual(EMPTY.bounds)
})

it('title_in_bounds: a title that is too wide takes two lines, then is cut', () => {
  const geometry = { ...EMPTY, bounds: { x: 0, y: 0, w: 184, h: 60 } }
  const title = 'Questions on every company document of the last ten years'

  const { heading } = drawnPicture({ diagram: { title, subtitle: ' ' }, geometry }, [])

  // without a canvas, a letter of 24 px is 14.4 wide: 12 of them fit
  expect(heading).toEqual({ title: ['Questions on', 'every compa…'], subtitle: [] })
})

it('turns an elbow along its longer side, and not when it is flat', () => {
  const bend = at(50, 20)
  expect(cornersOf({ start: at(0, 0), bend, end: at(100, 40) })).toEqual([at(50, 0), at(50, 40)])
  expect(cornersOf({ start: at(0, 0), bend, end: at(40, 100) })).toEqual([at(0, 20), at(40, 20)])
  const flat = markArrowPath({
    type: 'arrow',
    line: 'elbow',
    start: at(0, 0),
    bend: at(0, 0),
    end: at(0, 0),
  })
  expect(`${flat.line}${flat.head}`).not.toMatch(/NaN|Infinity/)
})

it('draws a dot for a click of the pencil, and nothing for no point', () => {
  expect(pencilPath([at(5, 6)])).toBe('M5 6h0.01')
  expect(pencilPath([])).toBe('')
})
