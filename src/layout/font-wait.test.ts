import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { waitForFonts } from './font-wait'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

function setUp() {
  let resolve = () => {}
  let reject = (_: Error) => {}
  const loading = new Promise<void>((onLoaded, onFailed) => {
    resolve = onLoaded
    reject = onFailed
  })
  const fonts = waitForFonts(loading)
  const onStart = vi.fn()
  fonts.ready.then(onStart)
  return { fonts, onStart, resolve, reject }
}

it('starts as soon as the fonts are there', async () => {
  const { fonts, onStart, resolve } = setUp()
  const onReady = vi.fn()

  await vi.advanceTimersByTimeAsync(10)
  expect(onStart).not.toHaveBeenCalled()
  resolve()
  await vi.advanceTimersByTimeAsync(0)

  expect(onStart).toHaveBeenCalledOnce()
  fonts.onLate(onReady)
  await vi.advanceTimersByTimeAsync(0)
  expect(onReady).not.toHaveBeenCalled()
})

it('starts without them after 2 s, and says when they arrive', async () => {
  const { fonts, onStart, resolve } = setUp()
  const onReady = vi.fn()

  await vi.advanceTimersByTimeAsync(1999)
  expect(onStart).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(onStart).toHaveBeenCalledOnce()

  fonts.onLate(onReady)
  expect(onReady).not.toHaveBeenCalled()
  expect(fonts.isLate()).toBe(true)
  resolve()
  await vi.advanceTimersByTimeAsync(0)
  expect(onReady).toHaveBeenCalledOnce()
  expect(fonts.isLate()).toBe(false)
})

it('goes on with the font of the system when the files cannot be read', async () => {
  const { fonts, onStart, reject } = setUp()
  const onReady = vi.fn()

  fonts.onLate(onReady)
  reject(new Error('no file'))
  await vi.advanceTimersByTimeAsync(0)

  expect(onStart).toHaveBeenCalledOnce()
  expect(onReady).not.toHaveBeenCalled()
  expect(fonts.isLate()).toBe(false)
})
