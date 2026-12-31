import { cn } from 'cn'
import type { ReactNode } from 'react'
import { CanvasGrid } from '@/components/canvas-grid'

interface MiddleProps {
  children: ReactNode
  /** Over a canvas that is there: only the buttons take the pointer. */
  isOver?: boolean
}

/** What the canvas says when it has no diagram to show. */
export function Middle({ children, isOver = false }: MiddleProps) {
  return (
    <div
      className={cn(
        'absolute inset-0',
        isOver && 'pointer-events-none [&_button]:pointer-events-auto',
      )}
    >
      {isOver ? null : <CanvasGrid />}
      <div className="relative flex h-full flex-col items-center justify-center gap-1 p-9 text-center">
        {children}
      </div>
    </div>
  )
}
