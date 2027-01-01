import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, it } from 'vitest'

const files = [
  ...readdirSync('.'),
  ...readdirSync('docs', { recursive: true, encoding: 'utf8' }).map((name) => join('docs', name)),
]
  // the issues quote texts that are not links
  .filter((name) => name.endsWith('.md') && !name.includes('issues'))

it.each(files)('has no broken link in %s', (file) => {
  const links = readFileSync(file, 'utf8').matchAll(
    /(?:\]\(|(?:src|srcset|href)=")(?!https?:|#|mailto:|data:)([^)"\s#]+)/g,
  )
  const broken = [...links]
    .map(([, link]) => link ?? '')
    .filter((link) => !existsSync(join(dirname(file), link)))
  expect(broken).toEqual([])
})
