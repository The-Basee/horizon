import { type PointerEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Component, ItemId, Operation, Point } from '@/ipc'
import type { Rect } from '@/layout'
import { pictureSize } from '@/layout/measure'
import { moveItems } from '@/layout/pins'
import { asksFor } from '@/lib/shortcuts'
import tokens from '../../../../../docs/design/tokens.json'
import { followPointer } from '../../draw/follow-pointer'
import type { Save } from '../../panel/hooks/use-save'
import type { Picture } from '../to-flow'

/** As in the core. */
const SMALLEST = 24
const LARGEST = 512
/** Of one press of a key. */
const STEP = 16
/** Over this many components, the arrows are simple lines until the release. */
const MANY = 100

/** A corner of the box, from its middle: -1 or 1. */
export type Corner = Point

/** The box of a logo of another size. The corner across the one that is held stays where it is. */
export function resized(component: Component, box: Rect, size: number, { x, y }: Corner) {
  const before = pictureSize(component, tokens)
  const next = Math.round(Math.min(LARGEST, Math.max(SMALLEST, size)))
  const w = Math.max(pictureSize({ ...component, size: null }, tokens), next)
  const h = box.h - before + next
  const rect = { x: x < 0 ? box.x + box.w - w : box.x, y: y < 0 ? box.y + box.h - h : box.y, w, h }
  return { size: next, rect }
}

type Draft = { of: number; id: ItemId; size: number; rect: Rect }

function drawn({ diagram, geometry }: Picture, { id, size, rect }: Draft): Picture {
  const next = {
    diagram: {
      ...diagram,
      components: diagram.components?.map((item) => (item.id === id ? { ...item, size } : item)),
    },
    geometry: { ...geometry, boxes: { ...geometry.boxes, [id]: rect } },
  }
  const isQuick = (diagram.components?.length ?? 0) > MANY
  return { ...next, geometry: moveItems(next, [id], { x: 0, y: 0 }, isQuick) }
}

const operationsOf = ({ id, size, rect: { x, y } }: Draft): Operation[] => [
  { op: 'update_component', target: id, patch: { size } },
  // or the layout would move it to make room
  { op: 'pin', target: id, position: { x, y } },
]

interface ResizeOptions {
  picture: Picture
  selection: ItemId[]
  save: Save
}

/** Changes the size of the selected logo, with its corners or with the keys. */
export function useResize({ picture, selection, save }: ResizeOptions) {
  const [draft, setDraft] = useState<Draft | null>(null)
  // until the picture with the saved size arrives
  const current = draft?.of === picture.geometry.revision ? draft : null
  const shown = useMemo(() => (current ? drawn(picture, current) : picture), [picture, current])
  const [id] = selection.length === 1 ? selection : []
  const component = picture.diagram.components?.find((item) => item.id === id)
  const box = id ? picture.geometry.boxes[id] : undefined

  const finish = async (last: Draft) => {
    if (!(await save(operationsOf(last)))) setDraft(null)
  }
  const draftOf = (size: number, corner: Corner): Draft | null =>
    component && box
      ? {
          of: picture.geometry.revision,
          id: component.id,
          ...resized(component, box, size, corner),
        }
      : null

  const drag = (event: PointerEvent, corner: Corner, toBoard: (at: Point) => Point) => {
    if (event.button !== 0 || !component) return
    event.stopPropagation()
    const from = toBoard({ x: event.clientX, y: event.clientY })
    const before = pictureSize(component, tokens)
    let next: Draft | null = null
    followPointer(
      event,
      ({ clientX, clientY }) => {
        const to = toBoard({ x: clientX, y: clientY })
        const by = Math.max((to.x - from.x) * corner.x, (to.y - from.y) * corner.y)
        next = draftOf(before + by, corner)
        setDraft(next)
      },
      (isCancelled) => {
        if (isCancelled) setDraft(null)
        else if (next) void finish(next)
      },
    )
  }

  const step = (by: number) => {
    const next =
      component && draftOf((current?.size ?? pictureSize(component, tokens)) + by, CORNER)
    if (!next) return false
    setDraft(next)
    void finish(next)
    return true
  }
  const latest = useRef(step)
  useLayoutEffect(() => {
    latest.current = step
  })
  useLayoutEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const by = asksFor(event, 'larger') ? STEP : asksFor(event, 'smaller') ? -STEP : 0
      if (by !== 0 && latest.current(by)) event.preventDefault()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return { shown, drag, box: component && id ? shown.geometry.boxes[id] : undefined }
}

/** With the keys, the top left stays. */
const CORNER = { x: 1, y: 1 }
