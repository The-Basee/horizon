import type { Paint } from './theme.ts'

type TextStyle = { size: number; line: number; weight: number; tracking: number }

interface SceneTextProps {
  lines: string[]
  /** The left edge of the lines, or their middle. */
  x: number
  /** The top of the first line. */
  top: number
  style: TextStyle
  paint: Paint
  isCentered?: boolean
}

/** The page calls its Inter "Inter Variable": first, so that another Inter on the computer is not used. */
const FONTS = 'Inter Variable, Inter, Noto Sans Arabic, sans-serif'
/** From the middle of a line to its baseline, for a size of 1: from the ascent and the descent of Inter. */
const BASELINE = 0.3638
const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}]/u
const STARTS_RTL = /^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}]/u

/**
 * One `<text>` for each line. A right-to-left text is put between two Unicode marks that isolate it,
 * and not under `direction="rtl"`, which would also turn `text-anchor` around.
 */
export function SceneText({ lines, x, top, style, paint, isCentered }: SceneTextProps) {
  const whole = lines.join(' ')
  const isRtl = STARTS_RTL.test(whole)
  // a space between two letters breaks the joined Arabic ones
  const tracking = RTL.test(whole) ? 0 : style.tracking * style.size
  return lines.map((line, index) => {
    const middle = top + (index + 0.5) * style.line
    const baseline = Math.round((middle + BASELINE * style.size) * 100) / 100
    return (
      <text
        key={baseline}
        x={x}
        y={baseline}
        fontFamily={FONTS}
        fontSize={style.size}
        fontWeight={style.weight}
        letterSpacing={tracking || undefined}
        textAnchor={isCentered ? 'middle' : undefined}
        fill={paint.color}
        fillOpacity={paint.opacity}
      >
        {isRtl ? `\u2067${line}\u2069` : line}
      </text>
    )
  })
}
