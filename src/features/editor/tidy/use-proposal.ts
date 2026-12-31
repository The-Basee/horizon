import { useCallback, useEffect, useRef, useState } from 'react'
import { createLayout } from '@/layout'
import { checkLayout } from '@/layout/check/check-layout'
import type { Picture } from '../canvas/to-flow'

/** Long enough after a change to not compute between two of them. */
const IDLE_MS = 1500
/** Fewer crossings are easy to read, and one more can already double them. */
const LEAST = 8

/**
 * Whether to propose Tidy up: small changes keep everything in place, and after many of them the arrows can cross
 * twice as much as in a whole layout. Once, until the next Tidy up.
 */
export function useProposal(picture: Picture | null, isTidying: boolean) {
  const [state, setState] = useState<'watching' | 'proposed' | 'closed'>('watching')
  // a diagram that was only opened is left alone
  const opened = useRef<Picture | null>(null)

  useEffect(() => {
    if (isTidying) setState('watching')
  }, [isTidying])

  useEffect(() => {
    opened.current ??= picture
    if (!picture || picture === opened.current || state !== 'watching' || isTidying) return
    // its own worker: the next change does not wait for this one
    let layout: ReturnType<typeof createLayout> | undefined
    let isOld = false
    const timer = setTimeout(async () => {
      const { diagram, geometry } = picture
      const crossings = checkLayout(diagram, geometry).metrics.crossings
      if (crossings < LEAST) return
      layout = createLayout()
      const whole = await layout.layout(diagram, geometry.revision)
      layout.close()
      if (isOld || !whole.ok) return
      const fewest = checkLayout(diagram, whole.geometry).metrics.crossings
      if (crossings >= 2 * fewest) setState('proposed')
    }, IDLE_MS)
    return () => {
      isOld = true
      clearTimeout(timer)
      layout?.close()
    }
  }, [picture, state, isTidying])

  return {
    isProposed: state === 'proposed',
    closeProposal: useCallback(() => setState('closed'), []),
  }
}
