import { useCallback, useEffect, useRef, useState } from 'react'
import { commands, errorMessage, type KitHit } from '@/ipc'

const WAIT_MS = 60
const MOST_RESULTS = 8

export type Results = {
  /** What was searched: the person can have typed more since. */
  text: string
  hits: KitHit[]
  /** Why the icons cannot be searched. */
  failure: string | null
}

/** Searches the kit shortly after the last key. `search` does it at once and answers for this text. */
export function useKitSearch(text: string, projectId: string) {
  const [results, setResults] = useState<Results | null>(null)
  const lastRequest = useRef(0)

  const search = useCallback(async (): Promise<Results> => {
    lastRequest.current += 1
    const request = lastRequest.current
    let found: Results
    try {
      const hits = await commands.searchKit(text, projectId, MOST_RESULTS)
      found = { text, hits, failure: null }
    } catch (error) {
      found = { text, hits: [], failure: errorMessage(error) }
    }
    // an old answer never replaces a newer one
    if (request === lastRequest.current) setResults(found)
    return found
  }, [text, projectId])

  useEffect(() => {
    const timer = setTimeout(search, WAIT_MS)
    return () => clearTimeout(timer)
  }, [search])

  return { results, search }
}
