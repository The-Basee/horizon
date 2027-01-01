// Makes the animation and the diagram of the README again: an agent draws Horizon in the real app. It needs ffmpeg.
// Run from the root, after `pnpm e2e:build`: pnpm readme:film. With --made, it only encodes the pictures of the last time.
import { execFileSync } from 'node:child_process'
import { copyFileSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'

const PICTURES = 'e2e/results/film'
const FILM = 'docs/assets/agent-draws.webp'
const MAX_BYTES = 5_000_000

if (!process.argv.includes('--made')) {
  rmSync(PICTURES, { recursive: true, force: true })
  const env = { ...process.env, FILM: '1' }
  execFileSync('pnpm', ['exec', 'vitest', 'run', '--config', 'e2e/vitest.config.ts'], { stdio: 'inherit', env })
}

// each picture stays until the next one was taken, so the film has the speed of the app
const shots = JSON.parse(readFileSync(`${PICTURES}/shots.json`, 'utf8'))
const list = shots.map(({ file, at }, index) => {
  const seconds = ((shots[index + 1]?.at ?? at + 2000) - at) / 1000
  return `file '${file.split(/[\\/]/).at(-1)}'\nduration ${seconds}`
})
writeFileSync(`${PICTURES}/list.txt`, `${list.join('\n')}\n`)
execFileSync(
  'ffmpeg',
  ['-y', '-loglevel', 'error', '-f', 'concat', '-i', `${PICTURES}/list.txt`, '-vf', 'fps=10', '-c:v', 'libwebp_anim']
    .concat(['-quality', '80', '-compression_level', '6', '-loop', '0', FILM]),
  { stdio: 'inherit' },
)
copyFileSync(`${PICTURES}/diagram.png`, 'docs/assets/how-it-is-built.png')
const { size } = statSync(FILM)
console.log(`${FILM}: ${(size / 1e6).toFixed(1)} MB, ${shots.length} pictures`)
if (size > MAX_BYTES) throw new Error('the animation is more than 5 MB')
