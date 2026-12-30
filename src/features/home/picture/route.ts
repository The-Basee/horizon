import type { Cell } from './place'

export type Sizes = {
  width: number
  height: number
  /** From one column, or one row, to the next. */
  columnStep: number
  rowStep: number
  /** From the side of a box to the turn of its line. */
  turn: number
  radius: number
}

type Point = [x: number, y: number]

/** A line with right angles between two boxes: along the row, then at the turn up or down to the other row. */
export function route(from: Cell, to: Cell, sizes: Sizes): Point[] {
  const { width, height, columnStep, rowStep, turn } = sizes
  const middle = (cell: Cell) => cell.row * rowStep + height / 2
  const left = (cell: Cell) => cell.column * columnStep
  const right = (cell: Cell) => left(cell) + width

  if (from.column < to.column) {
    const start: Point = [right(from), middle(from)]
    const end: Point = [left(to), middle(to)]
    return from.row === to.row
      ? [start, end]
      : [start, [start[0] + turn, start[1]], [start[0] + turn, end[1]], end]
  }
  if (from.column === to.column && Math.abs(from.row - to.row) === 1) {
    const x = left(from) + width / 2
    const isDown = from.row < to.row
    return [
      [x, from.row * rowStep + (isDown ? height : 0)],
      [x, to.row * rowStep + (isDown ? 0 : height)],
    ]
  }
  // back, or past a neighbour: around the right side
  const x = Math.max(right(from), right(to)) + turn
  return [
    [right(from), middle(from)],
    [x, middle(from)],
    [x, middle(to)],
    [right(to), middle(to)],
  ]
}

/** The path of a line, with round corners. */
export function pathOf(points: Point[], radius: number): string {
  return points
    .map(([x, y], index) => {
      const before = points[index - 1]
      const after = points[index + 1]
      if (!before) return `M${x} ${y}`
      if (!after) return `L${x} ${y}`
      const towards = ([toX, toY]: Point, side: Point): Point => {
        const length = Math.hypot(toX - x, toY - y) || 1
        const cut = Math.min(radius, length / 2)
        return [side[0] + ((toX - x) / length) * cut, side[1] + ((toY - y) / length) * cut]
      }
      return `L${towards(before, [x, y])} Q${x} ${y} ${towards(after, [x, y])}`
    })
    .join('')
}
