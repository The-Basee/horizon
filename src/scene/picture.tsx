import type { Rect } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import { SceneText } from './scene-text.tsx'
import type { Theme } from './theme.ts'
import { Well } from './well.tsx'

/** The pictures of a diagram as data URIs, by the key of the kit. */
export type Assets = Readonly<Record<string, string>>

interface PictureProps {
  asset: string | undefined
  /** Its first letter replaces a missing picture. */
  name: string
  rect: Rect
  theme: Theme
  idPrefix: string
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** The picture of an asset, or nothing when it is missing. A link to elsewhere is not a picture. */
export function assetOf(assets: Assets, key: string | null | undefined): string | undefined {
  const asset = key && Object.hasOwn(assets, key) ? assets[key] : undefined
  return asset?.startsWith('data:image/') ? asset : undefined
}

/** An icon, or a well with a letter. As an `<image>`, an icon can never run code. */
export function Picture({ asset, name, rect, theme, idPrefix }: PictureProps) {
  const { x, y, w, h } = rect
  if (asset) return <image x={x} y={y} width={w} height={h} href={asset} />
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
