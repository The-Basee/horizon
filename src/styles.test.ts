import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = readFileSync('src/styles.css', 'utf8')
const { colors } = JSON.parse(readFileSync('docs/design/tokens.json', 'utf8')) as {
  colors: Record<string, string>
}

it.each(Object.entries(colors))('has the colour %s of tokens.json', (name, value) => {
  const variable = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

  expect(css).toContain(`  --${variable}: ${value};`)
})

it('takes the fonts from the app, never from an address', () => {
  expect(css).toContain('@import "@fontsource-variable/inter";')
  expect(css).toContain('@import "@fontsource-variable/geist-mono";')
  expect(css).not.toMatch(/https?:/)
})

it('stops every movement when the system asks for less, outside the layers so that it wins', () => {
  const block = css.match(/^@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?^\}/m)?.[0]

  expect(block).toContain('animation-duration: 0s;')
  expect(block).toContain('transition-duration: 0s;')
})
