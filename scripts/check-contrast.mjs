// Fails when a colour of docs/design/tokens.json is too close to what is behind it. src/styles.test.ts checks that the app uses them.
// Run from the root: node scripts/check-contrast.mjs
import { readFileSync } from 'node:fs'

const { colors } = JSON.parse(readFileSync('docs/design/tokens.json', 'utf8'))
const errors = []

/** '#rrggbb' or '#rrggbbaa' as [red, green, blue, opacity], opacity from 0 to 1. */
function parse(name) {
  const hex = colors[name]
  if (!/^#([0-9a-f]{6}|[0-9a-f]{8})$/.test(hex ?? '')) throw new Error(`tokens.json: colors.${name} is not a colour: ${hex}`)
  const [r, g, b, a = 255] = hex.slice(1).match(/../g).map((pair) => Number.parseInt(pair, 16))
  return [r, g, b, a / 255]
}

/** What the eye sees when the layers lie on each other, the lowest first. A layer is a name, or [name, opacity]. */
function flatten(layers) {
  return layers.reduce((below, layer) => {
    const [name, opacity] = Array.isArray(layer) ? layer : [layer]
    const [r, g, b, own] = parse(name)
    const a = opacity ?? own
    return [r, g, b].map((channel, i) => channel * a + below[i] * (1 - a))
  }, [0, 0, 0])
}

/** WCAG 2.2 relative luminance. */
function luminance(rgb) {
  const [r, g, b] = rgb.map((channel) => channel / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(front, behind) {
  const [light, dark] = [luminance(flatten([...behind, front])), luminance(flatten(behind))].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}

// The window sky is brightest at the top and fades into night: the opacity of night is the one at that height of the sidebar.
const searchRow = ['windowSkyMiddle', ['night', 0.05], 'glassFill']
const homeRow = ['windowSkyMiddle', ['night', 0.12], 'glassSelected']
const kitRow = ['windowSkyMiddle', ['night', 0.2]]
const card = ['node', 'cardSheen']

/** [front, what is behind it, the least contrast]. Text needs 4.5, a line or a control 3. */
const PAIRS = [
  ['starlight', ['night'], 4.5],
  ['textSecondary', ['night'], 4.5],
  ['textTertiary', ['night'], 4.5],
  ['sky', ['night'], 4.5],
  ['starlight', ['dusk'], 4.5],
  ['textSecondary', ['dusk'], 4.5],
  ['textTertiary', ['dusk'], 4.5],
  ['starlight', ['raised'], 4.5],
  ['textSecondary', ['raised'], 4.5],
  ['starlight', ['raised', 'glassSelected'], 4.5],
  ['textSecondary', ['raised', 'glassSelected'], 4.5],
  ['starlight', card, 4.5],
  ['textSecondary', card, 4.5],
  ['textOnLight', ['starlight'], 4.5],
  ['textOnLight', ['sky'], 4.5],
  ['starlight', ['night', 'glassFill'], 4.5],
  ['textSecondary', ['night', 'glassFill'], 4.5],
  ['starlight', ['night', 'glassSelected'], 4.5],
  ['textSecondary', ['night', 'glassPanel'], 4.5],
  ['starlight', searchRow, 4.5],
  ['starlight', homeRow, 4.5],
  ['textSecondary', kitRow, 4.5],
  ['starlight', [...kitRow, 'glassFill'], 4.5],
  // the outlines that carry a meaning, the lines of a diagram, and the focus ring
  ['dawn', ['night'], 3],
  ['dawn', card, 3],
  ['sky', card, 3],
  ['line', ['night'], 3],
  ['line', ['night', 'glassPanel'], 3],
  ['arrow', ['night', 'glassPanel'], 3],
  ['starlight', ['windowSkyMiddle'], 3],
]

for (const [front, behind, least] of PAIRS) {
  const ratio = contrast(front, behind)
  if (ratio < least) errors.push(`${front} on ${behind.join(' + ')}: ${ratio.toFixed(2)}, needs ${least}`)
}

if (errors.length) {
  console.error(`Contrast check failed (${errors.length}):\n- ${errors.join('\n- ')}\nColours: docs/design/tokens.json`)
  process.exit(1)
}
console.log(`Contrast check passed (${PAIRS.length} pairs)`)
