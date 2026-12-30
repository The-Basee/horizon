import type { AssetData } from '@/ipc'
import type { Rect } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { SceneText } from './scene-text.tsx'
import type { Theme } from './theme.ts'
import { Well } from './well.tsx'

/** The icons of a diagram, by the key of the kit. */
export type Assets = Readonly<Record<string, Omit<AssetData, 'key'>>>

/** What one theme draws of an icon. */
export type Icon = {
  /** A data URI. */
  href: string
  hasSquare: boolean
}

interface PictureProps {
  icon: Icon | undefined
  /** Its first letter replaces a missing icon. */
  name: string
  rect: Rect
  /** The side of an icon that always has a well around it. Without it, the icon fills `rect`. */
  iconSize?: number
  theme: Theme
  idPrefix: string
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** How much of its square an icon takes when it has no well of its own. */
const IN_SQUARE = 0.75

/** The icon with this key, or nothing when it is missing. A link to elsewhere is not a picture. */
export function iconOf(
  assets: Assets,
  key: string | null | undefined,
  { scheme }: Pick<Theme, 'scheme'>,
): Icon | undefined {
  const asset = key && Object.hasOwn(assets, key) ? assets[key] : undefined
  if (!asset) return undefined
  const href = (scheme === 'dark' && asset.dark) || asset.light
  if (!href.startsWith('data:image/')) return undefined
  // the kit names the colour of the square, which is there on the theme of the other colour
  return { href, hasSquare: asset.background !== 'none' && asset.background !== scheme }
}

/** An icon, or a well with a letter. As an `<image>`, an icon can never run code. */
export function Picture({ icon, name, rect, iconSize, theme, idPrefix }: PictureProps) {
  const { x, y, w, h } = rect
  if (icon) {
    const { href, hasSquare } = icon
    const size = iconSize ?? (hasSquare ? h * IN_SQUARE : h)
    return (
      <>
        {iconSize || hasSquare ? (
          <Well rect={rect} idPrefix={idPrefix} square={hasSquare ? theme.iconSquare : undefined} />
        ) : null}
        <image
          x={x + (w - size) / 2}
          y={y + (h - size) / 2}
          width={size}
          height={size}
          href={href}
        />
      </>
    )
  }
  const first = graphemes.segment(name.trim())[Symbol.iterator]().next().value?.segment ?? ''
  const size = Math.max(10, Math.round(h * 0.4))
  return (
    <>
      <Well rect={rect} idPrefix={idPrefix} />
      <SceneText
        lines={[first.toLocaleUpperCase('en')]}
        x={x + w / 2}
        top={y}
        style={{ ...tokens.text.heading, size, line: h, tracking: 0 }}
        paint={theme.caption}
        isCentered
      />
    </>
  )
}
