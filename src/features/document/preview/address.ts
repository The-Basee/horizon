import { DIAGRAM } from '../toolbar/blocks'

/** Whether a link may leave the app. Rust checks it again before it opens anything. */
export function isOutside(address: string): boolean {
  return /^(https?:\/\/|mailto:)./i.test(address)
}

/** What an image of the document shows. Nothing is read from the internet or from the computer. */
export function imageKind(address: string): 'diagram' | 'inside' | 'refused' {
  if (address.replace(/^\.\//, '') === DIAGRAM) return 'diagram'
  // as an image, an SVG in the text can never run code
  return /^data:image\//i.test(address) ? 'inside' : 'refused'
}
