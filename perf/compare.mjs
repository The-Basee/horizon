// What each measure may be, and when one got worse. Raising a limit is a decision of the team.

/** `isMore`: more is better. `isClock`: a slower computer makes it longer. */
export const LIMITS = {
  start: { what: 'Start to usable Home', limit: 2000, unit: 'ms', isClock: true },
  open40: { what: 'Open 40 components, saved layout', limit: 1000, unit: 'ms', isClock: true },
  layout: { what: 'Full layout, 40 components and 60 connections', limit: 1000, unit: 'ms', isClock: true },
  change: { what: 'Small change, the slowest of 30', limit: 300, unit: 'ms', isClock: true },
  pan100: { what: 'Move around, 100 components', limit: 50, unit: 'frames/s', isMore: true },
  zoom100: { what: 'Zoom, 100 components', limit: 50, unit: 'frames/s', isMore: true },
  drag40: { what: 'Drag a component and its arrows, 40 components', limit: 50, unit: 'frames/s', isMore: true },
  search: { what: 'Kit search, from the key to the drawing', limit: 100, unit: 'ms', isClock: true },
  png40: { what: 'PNG at 2×, 40 components', limit: 3000, unit: 'ms', isClock: true },
  agentClosed: { what: 'First call of an agent, app closed', limit: 10_000, unit: 'ms', isClock: true },
  agentOpen: { what: 'Edit and picture for an agent, app open', limit: 2000, unit: 'ms', isClock: true },
  installer: { what: 'Installer', limit: 60, unit: 'MB' },
  appImage: { what: 'AppImage', limit: 100, unit: 'MB' },
  memory: { what: 'Memory with an agent connected', limit: 400, unit: 'MB' },
}

/** How much worse than the saved value a measure may be. */
const WORSE = 1.25
/** One frame of the screen: less is not seen, and is a large part of a short measure. */
const FRAME_MS = 17

export function median(values) {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * The measures that are over their limit, or worse than the saved ones. `calculation` is the time of a fixed
 * calculation: on a day when the computer is slower, its times are made shorter by as much, and its frames more. Never
 * the other way: a part of them is waiting, which a fast computer does not shorten. The limits are for the reference
 * laptop: a server without a graphics card is only compared with itself.
 */
export function problems(now, saved, { isReference = true } = {}) {
  const slower = saved ? Math.max(1, now.calculation / saved.calculation) : 1
  return Object.entries(now.values).flatMap(([name, value]) => {
    const { what, limit, unit, isMore, isClock } = LIMITS[name]
    const found = []
    if (isReference && (isMore ? value < limit : value > limit)) found.push(`${what}: ${value} ${unit}, the limit is ${limit}`)
    const before = saved?.values[name]
    if (before === undefined) return found
    const fair = isClock ? value / slower : isMore ? value * slower : value
    const isWorse = isMore ? fair * WORSE < before : fair > before * WORSE
    if (isWorse && !(isClock && fair - before < FRAME_MS)) found.push(`${what}: ${value} ${unit}, it was ${before}`)
    return found
  })
}
