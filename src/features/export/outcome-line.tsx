import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import type { Outcome } from './hooks/use-export'

interface OutcomeLineProps {
  outcome: Outcome
  onShow: (file: string) => void
}

/** How the last export went, with the way to its file. */
export function OutcomeLine({ outcome: { text, isProblem, file }, onShow }: OutcomeLineProps) {
  return (
    <>
      <span className={cn('min-w-0 wrap-anywhere', isProblem && 'text-destructive')}>{text}</span>
      {file ? (
        <Button variant="secondary" size="sm" onClick={() => onShow(file)}>
          Show in folder
        </Button>
      ) : null}
    </>
  )
}
