import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Splash } from '..'

const onDone = vi.fn()
const moment = () => screen.getByTestId('splash').dataset.moment
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
  onDone.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('skips on a key', () => {
  render(<Splash isReady={false} onDone={onDone} />)

  fireEvent.keyDown(window, { key: 'Enter' })

  expect(onDone).toHaveBeenCalledOnce()
})

it('skips on a click', () => {
  render(<Splash isReady={false} onDone={onDone} />)

  fireEvent.click(screen.getByTestId('splash'))

  expect(onDone).toHaveBeenCalledOnce()
})

it('waits on the third moment, and ends when ready', () => {
  const { rerender } = render(<Splash isReady={false} onDone={onDone} />)
  expect(moment()).toBe('1')
  wait(100)
  expect(moment()).toBe('2')
  wait(900)
  expect(moment()).toBe('3')
  wait(10_000)
  expect(moment()).toBe('3')

  rerender(<Splash isReady onDone={onDone} />)
  wait(450)
  expect(moment()).toBe('4')
  expect(onDone).not.toHaveBeenCalled()
  wait(650)

  expect(onDone).toHaveBeenCalledOnce()
})

it('shows the four moments in under two seconds when the app is ready at once', () => {
  render(<Splash isReady onDone={onDone} />)
  const seen = new Set([moment()])

  for (let ms = 0; ms < 1700; ms += 10) {
    wait(10)
    seen.add(moment())
  }

  expect([...seen]).toEqual(['1', '2', '3', '4'])
  expect(onDone).toHaveBeenCalled()
})

it('has no animation with reduced motion: the last picture, then Home', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const { rerender } = render(<Splash isReady={false} onDone={onDone} />)
  wait(10_000)
  expect(moment()).toBe('3')

  rerender(<Splash isReady onDone={onDone} />)

  expect(onDone).toHaveBeenCalledOnce()
})
