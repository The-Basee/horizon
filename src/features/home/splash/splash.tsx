import { cn } from 'cn'
import { type CSSProperties, useEffect, useState } from 'react'
import { LogoMark } from '@/components/logo-mark'
import { prefersReducedMotion } from '@/lib/reduced-motion'

type Moment = 1 | 2 | 3 | 4

/** How long each moment lasts. While the app loads, the third one waits. */
const LOADING_MS = { 1: 200, 2: 900, 3: undefined, 4: 600 }
/** Under one second in all, so an app that is ready is never held back. */
const READY_MS = { 1: 50, 2: 350, 3: 200, 4: 350 }

const EASE = {
  1: 'linear',
  2: 'cubic-bezier(0.16, 1, 0.3, 1)',
  3: 'cubic-bezier(0.2, 0, 0, 1)',
  4: 'cubic-bezier(0.6, 0, 0.1, 1)',
}

/** The sky, the glow and the line go away with the night; the mark goes to its place in the sidebar. */
const LOOK = {
  1: {
    sky: 'opacity-0',
    glow: 'scale-25 opacity-0',
    line: 'scale-x-6 opacity-50',
    mark: 'top-[calc(50%-132px)] left-[calc(50%-82px)]',
    name: 'translate-y-3.5 opacity-0',
  },
  2: {
    sky: 'opacity-75',
    glow: 'opacity-35',
    line: 'opacity-80',
    mark: 'top-[calc(50%-132px)] left-[calc(50%-82px)]',
    name: 'translate-y-3.5 opacity-0',
  },
  3: {
    sky: 'opacity-100',
    glow: 'scale-x-85 scale-y-115 opacity-20',
    line: 'scale-x-120 opacity-0',
    mark: 'top-[calc(50%-132px)] left-[calc(50%-82px)]',
    name: 'opacity-100',
  },
  4: {
    sky: 'opacity-0',
    glow: 'opacity-0',
    line: 'opacity-0',
    mark: 'top-14 left-5 scale-[0.104] max-lg:top-18 max-lg:left-8.5',
    name: 'opacity-0',
  },
}

const MOVING = 'absolute transition-all duration-(--moment) ease-(--ease)'

interface SplashProps {
  /** The app has its data, or knows that it cannot have it. */
  isReady: boolean
  onDone: () => void
}

/** From night to dawn, over the app while it opens. A key or a click ends it. */
export function Splash({ isReady, onDone }: SplashProps) {
  const [isStill] = useState(prefersReducedMotion)
  const [moment, setMoment] = useState<Moment>(isStill ? 3 : 1)
  const lengthMs = (isReady ? READY_MS : LOADING_MS)[moment]
  const look = LOOK[moment]

  useEffect(() => {
    window.addEventListener('keydown', onDone)
    window.addEventListener('click', onDone)
    return () => {
      window.removeEventListener('keydown', onDone)
      window.removeEventListener('click', onDone)
    }
  }, [onDone])

  useEffect(() => {
    if (isStill && isReady) onDone()
    if (isStill || lengthMs === undefined) return
    const timer = setTimeout(() => {
      if (moment === 4) onDone()
      else setMoment(moment === 1 ? 2 : moment === 2 ? 3 : 4)
    }, lengthMs)
    return () => clearTimeout(timer)
  }, [isStill, isReady, lengthMs, moment, onDone])

  return (
    <div
      aria-hidden
      data-testid="splash"
      data-moment={moment}
      style={{ '--moment': `${lengthMs ?? 400}ms`, '--ease': EASE[moment] } as CSSProperties}
      className="fixed inset-0 z-50 overflow-hidden"
    >
      <div className={cn(MOVING, 'inset-0 bg-background', moment === 4 && 'opacity-0')} />
      <div className={cn(MOVING, 'inset-0 bg-night-sky', look.sky)} />
      <div
        className={cn(
          MOVING,
          'top-[calc(50%-330px)] left-[calc(50%-650px)] h-150 w-325 bg-splash-glow',
          look.glow,
        )}
      />
      <div
        className={cn(
          MOVING,
          'top-[calc(50%-30px)] left-[calc(50%-500px)] h-px w-250 bg-splash-line',
          look.line,
        )}
      />
      {/* each half of the mark waits behind the horizon, which cuts it */}
      <div className={cn(MOVING, 'size-41 origin-top-left', look.mark)}>
        <div className="absolute inset-0 [clip-path:inset(0_0_40%)]">
          <LogoMark className={cn(MOVING, 'size-full', moment === 1 && 'translate-y-3/5')} />
        </div>
        <div className="absolute inset-0 [clip-path:inset(66%_0_0)]">
          <LogoMark
            className={cn(
              MOVING,
              'size-full',
              moment === 1 && '-translate-y-1/3',
              moment < 4 && 'opacity-45',
            )}
          />
        </div>
      </div>
      <p
        className={cn(
          MOVING,
          'inset-x-0 top-[calc(50%+54px)] text-center font-semibold text-[44px] leading-[50px] tracking-[-0.03em]',
          look.name,
        )}
      >
        Horizon
      </p>
    </div>
  )
}
