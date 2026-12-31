/** Who made the picture: `npm:simple-icons@16.42.0#go` is "Simple Icons". A page is shown by its site. */
export function sourceName(source: string | null | undefined): string {
  if (!source) return 'Added by you'
  if (URL.canParse(source) && source.startsWith('http')) return new URL(source).hostname
  const name = source.match(/^npm:(?:@[^/]+\/)?([^@#]+)/)?.[1]
  if (!name) return source
  return name.replace(/(^|-)(\w)/g, (_, dash, letter) => (dash && ' ') + letter.toUpperCase())
}

/** `CC-BY-SA-4.0` is "CC BY-SA 4.0". */
export function licenceName(licence: string): string {
  if (licence === 'custom') return 'Terms of its owner'
  return licence.replace(/^CC-/, 'CC ').replace(/-(\d[\d.]*)$/, ' $1')
}
