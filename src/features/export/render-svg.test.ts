import { expect, it } from 'vitest'
import { renderSvg } from './render-svg'

const box = { x: 10, y: 20, w: 184, h: 60 }
const drawing = {
  diagram: { title: 'Shop & co', components: [{ id: 'a', name: 'API' }] },
  geometry: {
    revision: 1,
    bounds: box,
    boxes: { a: box },
    groups: {},
    routes: {},
    text: { a: { name: ['API'], subtitle: [], cut: false } },
  },
  theme: 'dark' as const,
  assets: {},
}

it('names the picture, and writes a margin around the diagram', async () => {
  const svg = await renderSvg(drawing)

  const page = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
  expect(page.querySelector('title')?.textContent).toBe('Shop & co')
  expect(page.querySelector('desc')?.textContent).toBe('API')
  // the title is not in the picture
  expect([...page.querySelectorAll('text')].map(({ textContent }) => textContent)).toEqual([
    'A',
    'API',
  ])
  // 32 on each side
  expect(page.getAttribute('viewBox')).toBe('-22 -12 248 124')
  expect(page.getAttribute('width')).toBe('248')
})

it('leaves the background out when it is not wanted', async () => {
  const rects = async (background: 'plain' | 'sky' | 'none') =>
    (await renderSvg({ ...drawing, background })).split('<rect').length

  const without = await rects('none')
  expect((await rects('plain')) - without).toBe(1)
  // the colours, then what makes them fade
  expect((await rects('sky')) - without).toBe(3)
})
