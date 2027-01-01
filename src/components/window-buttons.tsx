import { getCurrentWindow } from '@/ipc'

/** On a grid of 14 pixels, each line on whole pixels: those of an icon set are blurred at this size. */
const BUTTONS = [
  { label: 'Minimise', sign: 'M2 7h10', run: () => getCurrentWindow().minimize() },
  {
    label: 'Maximise',
    sign: 'M4 2h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z',
    run: () => getCurrentWindow().toggleMaximize(),
  },
  { label: 'Close', sign: 'm3 3 8 8M11 3l-8 8', run: () => getCurrentWindow().close() },
]

/** The buttons of the window on Windows and Linux, on the sky over the page: there is no title bar. */
export function WindowButtons() {
  return (
    <div className="absolute end-2.5 top-0 flex h-8 items-center gap-2">
      {BUTTONS.map(({ label, sign, run }) => (
        <button
          key={label}
          type="button"
          // like those of the system, not a stop of the Tab key: the system has shortcuts for them
          tabIndex={-1}
          aria-label={label}
          title={label}
          onClick={() => void run()}
          className="flex size-6 items-center justify-center rounded-full outline-hidden bg-muted text-foreground transition-colors hover:bg-accent"
        >
          <svg
            aria-hidden
            viewBox="0 0 14 14"
            className="size-3.5 fill-none stroke-2 stroke-current"
          >
            <path d={sign} strokeLinecap="round" />
          </svg>
        </button>
      ))}
    </div>
  )
}
