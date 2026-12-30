import { cn } from 'cn'
import { LogoMark } from '@/components/logo-mark'

/** The mark and the name. The size of the text sets the size of both. */
export function LogoLockup({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-[0.26em] font-semibold text-[2.875rem] leading-[1.21] tracking-[-0.04em]',
        className,
      )}
    >
      <LogoMark className="size-[0.957em]" />
      Horizon
    </span>
  )
}
