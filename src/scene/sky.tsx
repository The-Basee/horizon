import type { Rect } from '@/layout'
import type { Theme } from './theme.ts'

const STARS = 60
/** Where the sky is as dark as the background, and how dark it is before. The same as `bg-night-sky`. */
const DUSK = [
  [0, 0],
  [0.3, 0.3],
  [0.54, 0.73],
  [0.8, 1],
] as const

/** Steps of an irrational number never fall in a row, and each picture has the same stars. */
const spread = (index: number, step: number) => (index * step) % 1

/** The night sky over the background of a file. */
export function Sky({ page: { x, y, w, h }, theme }: { page: Rect; theme: Theme }) {
  const [start, end] = theme.sky
  const area = { x, y, width: w, height: h }
  return (
    <g>
      <defs>
        <linearGradient id="sky-colors">
          <stop offset="0" stopColor={start.color} />
          <stop offset="1" stopColor={end.color} />
        </linearGradient>
        <linearGradient id="sky-dusk" x1="0" y1="0" x2="0" y2="1">
          {DUSK.map(([offset, opacity]) => (
            <stop
              key={offset}
              offset={offset}
              stopColor={theme.background.color}
              stopOpacity={opacity}
            />
          ))}
        </linearGradient>
      </defs>
      <rect {...area} fill="url(#sky-colors)" />
      <rect {...area} fill="url(#sky-dusk)" />
      {Array.from({ length: STARS }, (_, index) => {
        // fewer near the ground
        const height = spread(index, Math.SQRT2) ** 1.5
        const left = spread(index, 0.618034)
        return (
          <circle
            key={left}
            cx={Math.round(x + left * w)}
            cy={Math.round(y + height * h)}
            r={index % 5 === 0 ? 0.9 : 0.6}
            fill={theme.name.color}
            fillOpacity={index % 3 === 0 ? 0.6 : 0.35}
          />
        )
      })}
    </g>
  )
}
