interface SelectedOutlineProps {
  size: { w: number; h: number }
  radius: number
}

/** What the person selected. Over the drawing and not part of it: an export never shows it. */
export function SelectedOutline({ size: { w, h }, radius }: SelectedOutlineProps) {
  const width = 1.5
  return (
    <rect
      x={width / 2}
      y={width / 2}
      width={w - width}
      height={h - width}
      rx={radius - width / 2}
      strokeWidth={width}
      className="fill-none stroke-foreground/50"
    />
  )
}
