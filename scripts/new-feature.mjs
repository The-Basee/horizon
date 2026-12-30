// Creates src/features/<name>. Run: pnpm new:feature <kebab-name>
// Rules: guides/desktop/feature-modules.md
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const name = process.argv[2]
if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name ?? '')) {
  console.error('Usage: pnpm new:feature <kebab-case-name>')
  process.exit(1)
}
const pascal = name.replace(/(^|-)(\w)/g, (_, __, letter) => letter.toUpperCase())
const title = name[0].toUpperCase() + name.slice(1).replaceAll('-', ' ')
const dir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src/features', name)
if (existsSync(dir)) {
  console.error(`src/features/${name} already exists`)
  process.exit(1)
}
const files = {
  'index.ts': `export { ${pascal} } from './${name}'\n`,
  [`${name}.tsx`]: `export function ${pascal}() {
  return (
    <section aria-labelledby="${name}-title">
      <h2 id="${name}-title">${title}</h2>
    </section>
  )
}
`,
  [`${name}.test.tsx`]: `import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { ${pascal} } from '.'

it('has a title', () => {
  render(<${pascal} />)

  expect(screen.getByRole('heading', { name: '${title}' })).toBeInTheDocument()
})
`,
}
mkdirSync(dir, { recursive: true })
for (const [path, content] of Object.entries(files)) writeFileSync(join(dir, path), content)
console.log(`Created src/features/${name}. Next: show it from src/app.tsx.`)
