import { cn } from 'cn'
import iconMark from '@/assets/app-icon-mark.svg'
import iconStars from '@/assets/app-icon-stars.svg'

/** The icon of the installed app. */
export function AppIcon({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Horizon"
      className={cn(
        'relative block size-32 shrink-0 overflow-hidden rounded-[22.66%] bg-app-icon',
        className,
      )}
    >
      <img
        src={iconStars}
        alt=""
        className="absolute start-[-11.7%] top-[-3.9%] w-[154.7%] max-w-none"
      />
      <img
        src={iconMark}
        alt=""
        className="absolute start-[19.24%] top-[20.02%] w-[61.52%] max-w-none"
      />
      <span className="absolute inset-0 rounded-[inherit] border border-foreground/40" />
    </span>
  )
}
