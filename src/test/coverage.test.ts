import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const PRD = readFileSync('PRD-V0.md', 'utf8')
const TABLE = readFileSync('docs/coverage-v0.md', 'utf8')

/** `FR-LAY-001 to 007, 009`, and the ones that PRD V0 writes in full. */
function mustRequirements(prd: string) {
  const ranges = [...prd.matchAll(/^\| \w+ \| (FR-[A-Z]+-)([\d, to]+) \|/gm)]
  const taken = ranges.flatMap(([, area = '', numbers = '']) =>
    numbers.split(', ').flatMap((part) => {
      const [first = 0, last = first] = part.split(' to ').map(Number)
      return Array.from(
        { length: last - first + 1 },
        (_, index) => `${area}${String(first + index).padStart(3, '0')}`,
      )
    }),
  )
  const written = [...prd.matchAll(/\*\*(FR-[A-Z]+-\d+) \[M\]|^\| (NFR-[A-Z]+-\d+) \|/gm)]
  return [...taken, ...written.map(([, must, limit]) => must ?? limit ?? '')]
}

const missingIn = (table: string) =>
  mustRequirements(PRD).filter((id) => !table.includes(`\n| ${id} | `))

it('names each Must requirement of V0', () => {
  expect(mustRequirements(PRD)).toHaveLength(67)
  expect(missingIn(TABLE)).toEqual([])
})

it('coverage_script_finds_missing', () => {
  expect(missingIn(TABLE.replace('| FR-LAY-009 |', '| |'))).toEqual(['FR-LAY-009'])
})

it('names only tests that exist', () => {
  const gone = [...TABLE.matchAll(/`([^`]+)` › `([^`]+)`/g)].filter(
    ([, file = '', name = '']) => !existsSync(file) || !readFileSync(file, 'utf8').includes(name),
  )
  expect(gone.map(([text]) => text)).toEqual([])
})
