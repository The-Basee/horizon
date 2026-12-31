import { Minus, Square, X } from 'lucide-react'
import { getCurrentWindow } from '@/ipc'

const BUTTONS = [
  { label: 'Minimise', icon: Minus, run: () => getCurrentWindow().minimize() },
  { label: 'Maximise', icon: Square, run: () => getCurrentWindow().toggleMaximize() },
  { label: 'Close', icon: X, run: () => getCurrentWindow().close() },
]

/** The buttons of the window on Windows and Linux, on the sky over the page: there is no title bar. */
export function WindowButtons() {
  return (
    <div className="absolute end-2.5 top-0 flex h-8 items-center gap-2">
      {BUTTONS.map(({ label, icon: Icon, run }) => (
        <button
          key={label}
          type="button"
          // like those of the system, not a stop of the Tab key: the system has shortcuts for them
          tabIndex={-1}
          aria-label={label}
          title={label}
          onClick={() => void run()}
          className="flex size-5 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <Icon aria-hidden className={Icon === Square ? 'size-2' : 'size-2.5'} />
        </button>
      ))}
    </div>
  )
}
