import { cn } from 'cn'
import type { ComponentProps } from 'react'

/** Sky/Window: the night sky behind the sidebar and around the content. The window is dragged by it. */
export function WindowSky({ className, ...props }: ComponentProps<'div'>) {
  return <div data-tauri-drag-region className={cn('bg-window-sky', className)} {...props} />
}
