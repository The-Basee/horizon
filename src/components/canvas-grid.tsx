import { cn } from 'cn'

/** The dots behind a diagram. Fills its parent, which is positioned. */
export function CanvasGrid({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 bg-canvas-grid', className)}
    />
  )
}
