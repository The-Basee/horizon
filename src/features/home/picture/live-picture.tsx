import { Box } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { DiagramComponent } from '@/components/diagram-component'
import type { Diagram } from '@/ipc'
import { iconOf } from '@/scene/picture'
import { themes } from '@/scene/theme'
import { useAssetStore } from '@/stores/asset-store'
import { place } from './place'
import { pathOf, route, type Sizes } from './route'

/** The sizes of docs/design/tokens.json: a card, and what a group adds around it. */
const SIZES: Sizes = {
  width: 184,
  height: 60,
  columnStep: 288,
  rowStep: 148,
  turn: 25,
  radius: 10,
}
const GROUP = { padding: 14, header: 36 }
/** The design shows the diagram at this scale. It gets smaller when there is less room, never larger. */
const LARGEST = 0.84
/** The tip of an arrow stops this far from the card. */
const TIP = 3
/** The head of the arrow takes some room, so a label is in the middle of what is left. */
const HEAD = 5

/** The diagram of the latest project, with its groups and labels. Fills its parent. */
export function LivePicture({ diagram }: { diagram: Diagram }) {
  const { cells, groups, columns, rows } = place(diagram)
  const assets = useAssetStore((state) => state.assets)
  const connections = diagram.connections ?? []
  const width = (columns - 1) * SIZES.columnStep + SIZES.width + 2 * GROUP.padding
  const height = (rows - 1) * SIZES.rowStep + SIZES.height + GROUP.header + GROUP.padding
  const [room, scale] = useScale(width, height)
  // two connections that arrive together with one text show it once
  const labels = new Map<string, { x: number; y: number; text: string }>()

  const lines = connections.flatMap(({ id, from, to, label }) => {
    const [source, target] = [cells.get(from), cells.get(to)]
    if (!source || !target || source === target) return []
    const points = route(source, target, SIZES)
    const end = points.at(-1)
    const before = points.at(-2)
    if (!end || !before) return []
    if (label && end[1] === before[1]) {
      const start = points.length === 2 ? before[0] + SIZES.turn : before[0]
      labels.set(`${end}`, { x: (start + end[0]) / 2 - HEAD, y: end[1], text: label })
    }
    return [{ id, d: pathOf(points, SIZES.radius), end, before }]
  })

  return (
    <div ref={room} aria-hidden className="absolute inset-0">
      <div
        className="absolute top-1/2 left-1/2"
        style={{ width, height, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        {groups.map(({ group, column, row, rows: count }) => (
          <div
            key={group.id}
            className="absolute rounded-3xl border bg-glass-panel px-4 pt-2.5 text-muted-foreground text-xs"
            style={{
              left: column * SIZES.columnStep,
              top: row * SIZES.rowStep,
              width: SIZES.width + 2 * GROUP.padding,
              height: (count - 1) * SIZES.rowStep + SIZES.height + GROUP.header + GROUP.padding,
            }}
          >
            <span className="block truncate font-medium">{group.name}</span>
          </div>
        ))}
        <div className="absolute" style={{ left: GROUP.padding, top: GROUP.header }}>
          <svg aria-hidden width={1} height={1} className="absolute overflow-visible fill-none">
            {lines.map(({ id, d, end, before }) => (
              <g key={id}>
                <path d={d} className="stroke-[1.5] stroke-line" />
                <path
                  d={`M${-TIP - 5} -4L${-TIP} 0L${-TIP - 5} 4`}
                  className="stroke-[1.5] stroke-muted-foreground"
                  transform={`translate(${end}) rotate(${(Math.atan2(end[1] - before[1], end[0] - before[0]) * 180) / Math.PI})`}
                />
              </g>
            ))}
          </svg>
          {[...labels].map(([key, { x, y, text }]) => (
            <span
              key={key}
              className="absolute max-w-24 -translate-1/2 truncate rounded-md bg-background px-1.5 py-px font-medium text-muted-foreground text-xs"
              style={{ left: x, top: y }}
            >
              {text}
            </span>
          ))}
          {(diagram.components ?? []).map(({ id, name, subtitle, icon: key }) => {
            const cell = cells.get(id)
            const icon = iconOf(assets, key, themes.dark)
            return cell ? (
              <div
                key={id}
                className="absolute"
                style={{ left: cell.column * SIZES.columnStep, top: cell.row * SIZES.rowStep }}
              >
                <DiagramComponent
                  name={name}
                  subtitle={subtitle ?? undefined}
                  icon={
                    icon ? (
                      <img src={icon.href} alt="" />
                    ) : (
                      <Box className="text-muted-foreground" />
                    )
                  }
                  hasLightSquare={icon?.hasSquare}
                />
              </div>
            ) : null
          })}
        </div>
      </div>
    </div>
  )
}

/** How much smaller the diagram must be to fit in the room it has. */
function useScale(width: number, height: number) {
  const room = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(LARGEST)
  useLayoutEffect(() => {
    const element = room.current
    if (!element) return
    const measure = () => {
      const { clientWidth, clientHeight } = element
      setScale(Math.min(LARGEST, clientWidth / width, clientHeight / height))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    measure()
    return () => observer.disconnect()
  }, [width, height])
  return [room, scale] as const
}
