import type { Group } from '@/ipc'
import tokens from '../../docs/design/tokens.json'

/** An opacity of its own: not every reader of an exported SVG knows `#rrggbbaa`. */
export type Paint = { color: string; opacity: number }

export type GroupColor = NonNullable<Group['color']>

export type Theme = {
  /** Which picture of an icon it takes. */
  scheme: 'light' | 'dark'
  /** What is behind the diagram, and behind the label of an arrow. */
  background: Paint
  /** The night sky of the export, from the left to the right. It fades into the background. */
  sky: [Paint, Paint]
  node: Paint
  nodeSheen: Paint
  nodeBorder: Paint
  shadow: Paint
  iconWellTop: Paint
  iconWellBottom: Paint
  /** Behind an icon that has not enough contrast with a card: the opposite of the theme. */
  iconSquare: Paint
  name: Paint
  subtitle: Paint
  /** The name of a group, the label of an arrow and the letter of a missing icon. */
  caption: Paint
  arrow: Paint
  groups: Record<GroupColor, { fill: Paint; border: Paint }>
}

/** Final values: `resvg` does not read CSS variables. */
function paint(hex: string): Paint {
  const alpha = hex.slice(7)
  return {
    color: hex.slice(0, 7),
    opacity: alpha ? Math.round((Number.parseInt(alpha, 16) / 255) * 100) / 100 : 1,
  }
}

/** The design draws the neutral group only. The others keep its strength, with a line that shows the colour. */
function tint(color: string) {
  return { fill: { color, opacity: 0.06 }, border: { color, opacity: 0.32 } }
}

const { colors, groupColors } = tokens

const dark: Theme = {
  scheme: 'dark',
  background: paint(colors.night),
  sky: [paint(colors.skyBlue), paint(colors.skyViolet)],
  node: paint(colors.node),
  nodeSheen: paint(colors.cardSheen),
  nodeBorder: paint(colors.borderGlass),
  shadow: paint('#00000066'),
  iconWellTop: paint(colors.iconWellTop),
  iconWellBottom: paint(colors.iconWellBottom),
  iconSquare: paint(colors.starlight),
  name: paint(colors.starlight),
  // the tertiary text of the design has 4.3:1 on a card: this is the same grey with 4.6:1
  subtitle: paint('#868a9d'),
  caption: paint(colors.textSecondary),
  arrow: paint(colors.arrow),
  groups: {
    slate: { fill: paint(colors.glassPanel), border: paint(colors.borderSubtle) },
    blue: tint(groupColors.blue),
    green: tint(groupColors.green),
    amber: tint(groupColors.amber),
    red: tint(groupColors.red),
    violet: tint(groupColors.violet),
    pink: tint(groupColors.pink),
    teal: tint(groupColors.teal),
  },
}

/** The design is night only: the light theme waits for its colours (D0.1). */
export const themes = { dark }

export type ThemeName = keyof typeof themes
