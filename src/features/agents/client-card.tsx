import { Check, Copy, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

interface ClientCardProps {
  icon: LucideIcon
  name: string
  hint: string
  /** What to copy. */
  text: string
}

/** One AI client: what to do, and the text to copy. */
export function ClientCard({ icon: Icon, name, hint, text }: ClientCardProps) {
  const code = useRef<HTMLElement>(null)
  const [isCopied, setIsCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setIsCopied(true)
    } catch {
      // refused: with the text selected, the person can copy it
      if (code.current) getSelection()?.selectAllChildren(code.current)
    }
  }

  return (
    <section
      aria-label={name}
      className="flex flex-col gap-4 rounded-[14px] bg-glass-panel px-5.5 py-5"
    >
      <div className="flex items-center gap-3.5">
        <Icon aria-hidden className="size-6 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <h2 className="font-semibold text-base">{name}</h2>
          <p className="text-muted-foreground">{hint}</p>
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-lg bg-background px-3.5 py-2">
        <code
          ref={code}
          className="min-w-0 flex-1 select-text overflow-x-auto whitespace-nowrap font-mono text-[12px] leading-5"
        >
          {text}
        </code>
        <Button
          variant="secondary"
          aria-label={`Copy for ${name}`}
          onClick={copy}
          onBlur={() => setIsCopied(false)}
        >
          {isCopied ? <Check /> : <Copy />}
          <span aria-live="polite">{isCopied ? 'Copied' : 'Copy'}</span>
        </Button>
      </div>
    </section>
  )
}
