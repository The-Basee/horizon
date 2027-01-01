import { expect, it } from 'vitest'
import { ALL, isShortcut, keysOf } from './shortcuts'

const press = (key: string, options: Partial<KeyboardEvent> = {}) => ({
  key,
  code: '',
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...options,
})

it('shortcuts_unique: no two shortcuts have the same keys at the same time', () => {
  const taken = Object.values(ALL).flatMap(({ keys, when = 'always' }) =>
    keys.map((key) => `${key}, ${when}`),
  )
  expect(taken.filter((key, index) => taken.indexOf(key) !== index)).toEqual([])
})

it('tells a shortcut from the ones with more or fewer keys', () => {
  const ctrl = { ctrlKey: true }
  expect(isShortcut(press('z', ctrl), 'undo')).toBe(true)
  expect(isShortcut(press('Z', { ...ctrl, shiftKey: true }), 'undo')).toBe(false)
  expect(isShortcut(press('Z', { ...ctrl, shiftKey: true }), 'redo')).toBe(true)
  expect(isShortcut(press('d', ctrl), 'diamond')).toBe(false)
  expect(isShortcut(press('d', ctrl), 'duplicate')).toBe(true)
  expect(isShortcut(press('c', { metaKey: true }), 'copy')).toBe(false)
  // AltGr is Ctrl and Alt on Windows
  expect(isShortcut(press('z', { ...ctrl, altKey: true }), 'undo')).toBe(false)
})

it('works on other keyboards', () => {
  // French: "/" needs Shift, and a digit gives a sign without it
  expect(isShortcut(press('/', { shiftKey: true }), 'add')).toBe(true)
  expect(isShortcut(press('&', { code: 'Digit1', ctrlKey: true }), 'document')).toBe(true)
  expect(isShortcut(press('q', { code: 'KeyA' }), 'add')).toBe(false)
  // Arabic: another letter on the key of the Q
  expect(isShortcut(press('ض', { code: 'KeyQ' }), 'quickEntry')).toBe(true)
})

it('shows the keys', () => {
  expect(keysOf('redo')).toBe('Ctrl Shift Z')
  expect(keysOf('zoomIn')).toBe('+')
  expect(keysOf('nearest')).toBe('Alt arrows')
})
