// Builds horizon-mcp for an installer, with the name Tauri looks for. Tauri runs it: src-tauri/installer.conf.json
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'

const target = process.env.TAURI_ENV_TARGET_TRIPLE
if (!target) {
  console.error('Run it through: pnpm installers')
  process.exit(1)
}
const end = target.includes('windows') ? '.exe' : ''
execFileSync(
  'cargo',
  ['build', '--release', '--locked', '--package', 'horizon-mcp', '--target', target],
  { stdio: 'inherit' },
)
mkdirSync('target/bundled', { recursive: true })
copyFileSync(
  `target/${target}/release/horizon-mcp${end}`,
  `target/bundled/horizon-mcp-${target}${end}`,
)
