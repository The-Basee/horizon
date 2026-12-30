import { cn } from 'cn'
import mark from '@/assets/logo-mark.svg'

/** The disc cut by the horizon. Beside the name of the app or in a named control, so it has no name itself. */
export function LogoMark({ className }: { className?: string }) {
  return <img src={mark} alt="" className={cn('size-11 shrink-0', className)} />
}
