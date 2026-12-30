// Fails when the code breaks the desktop architecture (guides/desktop). Run: node scripts/check-architecture.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Features that put other features together. Every other feature stands alone. Adding one needs the owner. */
const ASSEMBLERS = ['editor']

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'src')
const errors = []
const fail = (file, message) => errors.push(`${file}: ${message}`)
const posix = (path) => path.split(sep).join('/')
const read = (path) => readFileSync(join(root, path), 'utf8')
const folders = (path) =>
  existsSync(join(root, path))
    ? readdirSync(join(root, path)).filter((name) => statSync(join(root, path, name)).isDirectory())
    : []
const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((name) => {
        const path = join(dir, name)
        return statSync(path).isDirectory() ? walk(path) : [path]
      })
    : []

/** The crates a Cargo.toml names in any dependency table. Comments are dropped first. */
function crates(path) {
  const names = []
  let inside = false
  for (const line of read(path).split('\n').map((l) => l.replace(/#.*/, '').trim())) {
    const table = line.match(/^\[(.+)\]$/)?.[1]
    if (table !== undefined) {
      const own = table.match(/(?:^|\.)(?:dev-|build-)?dependencies(?:\.(.+))?$/)
      inside = Boolean(own) && !own[1]
      if (own?.[1]) names.push(own[1].replaceAll('"', ''))
    } else if (inside) {
      const name = line.match(/^"?([\w-]+)"?\s*[.=]/)?.[1]
      if (name) names.push(name)
      const renamed = line.match(/\bpackage\s*=\s*"([^"]+)"/)?.[1]
      if (renamed) names.push(renamed)
    }
  }
  return names
}

// Rust: which crate may know what
for (const name of folders('crates')) {
  const manifest = `crates/${name}/Cargo.toml`
  if (!name.startsWith('horizon-')) fail(`crates/${name}`, 'crates are named horizon-<name>; use scripts/new-crate.mjs')
  if (!existsSync(join(root, manifest))) {
    fail(`crates/${name}`, 'has no Cargo.toml')
    continue
  }
  for (const crate of crates(manifest)) {
    if (/^(tauri|wry|tao)(-|$)/.test(crate)) fail(manifest, `depends on ${crate}; only src-tauri/ knows about windows`)
    if (crate === 'horizon') fail(manifest, 'depends on the app; dependencies point from src-tauri/ to crates/')
  }
}
for (const crate of crates('src-tauri/Cargo.toml')) {
  if (/^(rusqlite|libsqlite3-sys|sqlx|diesel)$/.test(crate)) fail('src-tauri/Cargo.toml', `depends on ${crate}; SQL lives in horizon-core`)
}

// Interface
const IMPORT = /(?:import|export)\s[^'";]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g
for (const file of walk(src).filter((path) => /\.tsx?$/.test(path))) {
  const rel = posix(relative(src, file))
  if (rel === 'ipc/bindings.ts' || rel.startsWith('components/ui/')) continue
  const name = rel.split('/').at(-1)
  const text = readFileSync(file, 'utf8')
  const isTest = /\.test\.tsx?$/.test(name) || rel.startsWith('test/')
  const owner = rel.match(/^features\/([^/]+)\//)?.[1]

  for (const match of text.matchAll(IMPORT)) {
    const spec = match[1] ?? match[2] ?? match[3]
    if (spec.startsWith('@tauri-apps/') && !rel.startsWith('ipc/') && !(isTest && spec === '@tauri-apps/api/mocks'))
      fail(rel, `imports ${spec}; only src/ipc/ talks to Tauri`)
    const target = spec.startsWith('@/')
      ? spec.slice(2)
      : spec.startsWith('.')
        ? posix(relative(src, resolve(dirname(file), spec)))
        : undefined
    if (target?.startsWith('ipc/bindings') && !rel.startsWith('ipc/')) fail(rel, 'imports the generated bindings; import from @/ipc')
    const feature = target?.match(/^features\/([^/]+)(\/.+)?$/)
    if (!feature || feature[1] === owner) continue
    if (owner && !ASSEMBLERS.includes(owner)) fail(rel, `imports feature "${feature[1]}"; features stand alone, move the shared part out of features/`)
    else if (!owner && rel.includes('/')) fail(rel, `imports feature "${feature[1]}"; only src/app.tsx and assembler features may`)
    else if (feature[2]) fail(rel, `imports a file inside feature "${feature[1]}"; import @/features/${feature[1]}`)
  }

  if (!/^[a-z0-9]+(-[a-z0-9]+)*(\.test|\.worker)?\.tsx?$/.test(name)) fail(rel, 'file names are kebab-case')
  if (/(^|\/)hooks\//.test(rel) && !name.startsWith('use-')) fail(rel, 'hook files start with use-')
  if (/(^|\/)stores\//.test(rel) && !isTest && !name.endsWith('-store.ts')) fail(rel, 'store files end with -store.ts')
  if (isTest) continue
  if (/\bfetch\(|\bnew (XMLHttpRequest|WebSocket|EventSource)\b/.test(text)) fail(rel, 'opens a connection; the interface only calls commands from @/ipc')
  if (/\b(localStorage|sessionStorage|indexedDB)\b/.test(text)) fail(rel, 'stores data in the webview; data lives in horizon-core')
  if (file.endsWith('.tsx') && (/['"`\s[]#[0-9a-fA-F]{3,8}\b/.test(text) || /\b(rgba?|hsla?|oklch)\(/.test(text)))
    fail(rel, 'colour literal; use the tokens of src/styles.css')
  if (/\bdark:(bg|text|border|ring|fill|stroke)-/.test(text)) fail(rel, 'dark: colour override; tokens already switch')
}
for (const name of folders('src/features')) {
  if (!existsSync(join(src, 'features', name, 'index.ts'))) fail(`src/features/${name}`, 'has no index.ts, its public API')
}

if (errors.length) {
  console.error(`Architecture check failed (${errors.length}):\n- ${errors.join('\n- ')}\nRules: guides/desktop/`)
  process.exit(1)
}
if (!process.argv.includes('--quiet')) console.log('Architecture check passed')
