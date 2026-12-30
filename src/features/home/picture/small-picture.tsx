import { cn } from 'cn'
import { Box } from 'lucide-react'
import type { Diagram } from '@/ipc'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { useAssetStore } from '@/stores/asset-store'
import { place } from './place'
import { pathOf, route, type Sizes } from './route'

const TILE = 34
/** The icon in the middle of a tile. */
const ICON = { x: 8.9, y: 8.9, width: 16.2, height: 16.2 }
const SIZES: Sizes = {
  width: TILE,
  height: TILE,
  columnStep: 86.4,
  rowStep: 42.8,
  turn: 26.2,
  radius: 4.4,
}
/** The card, and the room it keeps around the diagram. */
const CARD = { width: 260, height: 150, margin: 15.5 }

/** The diagram in the card of a project: an icon for each component, and the lines. */
export function SmallPicture({ diagram }: { diagram: Diagram }) {
  const { cells, columns, rows } = place(diagram)
  const assets = useAssetStore((state) => state.assets)
  if (cells.size === 0) return null
  const width = (columns - 1) * SIZES.columnStep + TILE
  const height = (rows - 1) * SIZES.rowStep + TILE
  const scale = Math.min(
    1,
    (CARD.width - 2 * CARD.margin) / width,
    (CARD.height - 2 * CARD.margin) / height,
  )
  const x = (CARD.width - width * scale) / 2
  const y = (CARD.height - height * scale) / 2

  const keys = new Map((diagram.components ?? []).map(({ id, icon }) => [id, icon]))

  return (
    <svg aria-hidden viewBox={`0 0 ${CARD.width} ${CARD.height}`} className="size-full">
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        {(diagram.connections ?? []).map(({ id, from, to }) => {
          const [source, target] = [cells.get(from), cells.get(to)]
          return source && target && source !== target ? (
            <path
              key={id}
              d={pathOf(route(source, target, SIZES), SIZES.radius)}
              className="fill-none stroke-[0.92] stroke-tertiary-foreground"
            />
          ) : null
        })}
        {[...cells].map(([id, { column, row }]) => {
          const icon = iconOf(assets, keys.get(id), themes.dark)
          return (
            <g
              key={id}
              transform={`translate(${column * SIZES.columnStep} ${row * SIZES.rowStep})`}
            >
              <rect
                width={TILE}
                height={TILE}
                rx={8}
                className={cn(
                  'stroke-[0.74] stroke-input',
                  icon?.hasSquare ? 'fill-foreground' : 'fill-card',
                )}
              />
              {icon ? (
                <image {...ICON} href={icon.href} />
              ) : (
                <Box {...ICON} className="text-muted-foreground" />
              )}
            </g>
          )
        })}
      </g>
    </svg>
  )
}
