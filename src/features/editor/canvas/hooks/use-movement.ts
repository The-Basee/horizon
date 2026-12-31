import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { mix } from '../mix'
import { type Fade, type Flow, type Picture, toFlow } from '../to-flow'

const DURATION_MS = 200

/**
 * Moves the items to their new place. A picture that arrives during a movement starts from what is on the screen.
 * What the person moves is there at once.
 */
export function useMovement(picture: Picture, isMoving: boolean): Flow {
  const [flow, setFlow] = useState(() => toFlow(picture))
  const onScreen = useRef({ picture, flow })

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
    let start: number | undefined
    let frame = requestAnimationFrame(function step(now) {
      start ??= now
      const progress = (now - start) / DURATION_MS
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
