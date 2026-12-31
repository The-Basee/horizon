import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { mix } from '../mix'
import { type Fade, type Flow, type Picture, toFlow } from '../to-flow'

const DURATION_MS = 200
/** After Tidy up, everything can move: the eye needs a little longer to follow it. */
export const TIDY_MS = 300

/**
 * Moves the items to their new place. A picture that arrives during a movement starts from what is on the screen.
 * What the person moves is there at once.
 */
export function useMovement(picture: Picture, isMoving: boolean, isTidying: boolean): Flow {
  const [flow, setFlow] = useState(() => toFlow(picture))
  const onScreen = useRef({ picture, flow })
  // not a reason to start again: Tidy up is over as soon as its places arrive
  const duration = useRef(DURATION_MS)
  useEffect(() => {
    duration.current = isTidying ? TIDY_MS : DURATION_MS
  }, [isTidying])

  useEffect(() => {
    const from = onScreen.current
    if (from.picture === picture) return
    const show = (next: Picture, fade?: Fade) => {
      onScreen.current = { picture: next, flow: toFlow(next, fade, onScreen.current.flow) }
      setFlow(onScreen.current.flow)
    }
    if (isMoving || prefersReducedMotion()) return show(picture)

    const { diagram, geometry } = picture
    const arrows = Object.fromEntries(
      from.flow.edges.map(({ id, data }) => [id, data?.arrows ?? []]),
    )
    const length = duration.current
    let start: number | undefined
    let frame = requestAnimationFrame(function step(now) {
      start ??= now
      const progress = (now - start) / length
      if (progress >= 1) return show(picture)
      const eased = 1 - (1 - progress) ** 3
      show(
        { diagram, geometry: mix(from.picture.geometry, geometry, eased) },
        { arrows, progress: eased },
      )
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [picture, isMoving])

  return flow
}
