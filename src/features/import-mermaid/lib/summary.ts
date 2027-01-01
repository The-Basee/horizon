import type { Flowchart } from './read-flowchart'

/** For example "14 components, 3 rectangles, 16 connections. Ignored: 4 styles, 2 links." */
export function summary({ components, groups, connections, ignored }: Flowchart): string {
  const found = [
    count(components.length, 'component'),
    ...(groups.length > 0 ? [count(groups.length, 'rectangle')] : []),
    count(connections.length, 'connection'),
  ]
  const left = (['styles', 'links', 'connections'] as const)
    .filter((what) => ignored[what] > 0)
    .map((what) => count(ignored[what], what.slice(0, -1)))
  return `${found.join(', ')}.${left.length > 0 ? ` Ignored: ${left.join(', ')}.` : ''}`
}

const count = (number: number, word: string) => `${number} ${word}${number === 1 ? '' : 's'}`
