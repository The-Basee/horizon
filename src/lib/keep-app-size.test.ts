import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { keepAppSize } from './keep-app-size'

let allow: () => void
beforeEach(() => {
  allow = keepAppSize()
})
afterEach(() => allow())

const isStopped = (event: Event) => !document.body.dispatchEvent(event)
const options = { bubbles: true, cancelable: true }

it.each(['+', '=', '-', '0'])('stops the zoom of the page with Ctrl and %s', (key) => {
  expect(isStopped(new KeyboardEvent('keydown', { key, ctrlKey: true, ...options }))).toBe(true)
  expect(isStopped(new KeyboardEvent('keydown', { key, metaKey: true, ...options }))).toBe(true)
  expect(isStopped(new KeyboardEvent('keydown', { key, ...options }))).toBe(false)
})

it('stops a pinch and leaves a scroll', () => {
  expect(isStopped(new WheelEvent('wheel', { deltaY: 5, ctrlKey: true, ...options }))).toBe(true)
  expect(isStopped(new WheelEvent('wheel', { deltaY: 5, ...options }))).toBe(false)
})

it('gives the canvas a wheel for a pinch on macOS and Linux', () => {
  const onWheel = vi.fn()
  document.body.addEventListener('wheel', onWheel, { once: true })
  const gesture = (type: string, scale: number) =>
    Object.assign(new Event(type, options), { scale })

  expect(isStopped(gesture('gesturestart', 1))).toBe(true)
  expect(isStopped(gesture('gesturechange', 2))).toBe(true)

  expect(onWheel.mock.calls[0]?.[0]).toMatchObject({ deltaY: -500, ctrlKey: true })
})
