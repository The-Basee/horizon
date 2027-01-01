import { expect, it } from 'vitest'
import { cut } from './cut'

it('cuts a long text, and never a character', () => {
  expect(cut('Web app', 7)).toBe('Web app')
  expect(cut('Web application', 5)).toBe('Web…')
  expect(cut('👩‍👩‍👧👩‍👩‍👧👩‍👩‍👧', 2)).toBe('👩‍👩‍👧…')
})
