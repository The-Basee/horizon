import type { ReactNode } from 'react'

/** One message at the bottom of the canvas, with what can be done about it. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl border bg-popover py-1.5 ps-4 pe-1.5 shadow-lg">
      {children}
    </div>
  )
}
