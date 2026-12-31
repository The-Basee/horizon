/** The whole canvas, however far it is moved: the limit of Rust. */
export const WHOLE = { x: -1_000_000, y: -1_000_000, width: 2_000_000, height: 2_000_000 }

/** Over everything while the hand is held, so that a drag moves the board and nothing on it. */
export function HandArea() {
  return (
    <rect
      data-testid="hand"
      {...WHOLE}
      fill="transparent"
      className="pointer-events-auto cursor-grab active:cursor-grabbing"
    />
  )
}
