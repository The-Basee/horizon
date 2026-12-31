import { useCallback, useEffect, useState } from 'react'

/** How long a message stays that asks for nothing. */
const STAYS_MS = 8000

export type Said = {
  text: string
  /** The change that the message offers to undo, while it is the last one. */
  revision?: number
}

/** A message about what was just done. The next one takes its place. */
export function useSaid() {
  const [said, setSaid] = useState<Said | null>(null)
  const say = useCallback((text: string, revision?: number) => setSaid({ text, revision }), [])
  const forget = useCallback(() => setSaid(null), [])
  useEffect(() => {
    if (!said) return
    const timer = setTimeout(forget, STAYS_MS)
    return () => clearTimeout(timer)
  }, [said, forget])
  return { said, say, forget }
}
