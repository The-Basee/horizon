import { useEffect, useReducer, useRef, useState } from 'react'
import { commands } from '@/ipc'
import { createLayout, type Geometry, type LayoutClient } from '@/layout'
import { loadIcons } from '@/stores/asset-store'
import { openDiagram, useDiagramStore } from '@/stores/diagram-store'
import { replaceGroups } from '../old-groups'
import type { Picture } from '../to-flow'

export type CanvasState =
  | { kind: 'loading' }
  | { kind: 'unreadable'; message: string | null }
  | { kind: 'empty' }
  /** `picture` is the last one that worked, while the layout of a newer revision runs or after it failed. */
  | { kind: 'shown'; picture: Picture | null; hasFailed: boolean }

/** Follows a diagram: each new revision gets its places, from the database or from the layout. */
export function usePicture(diagramId: string): { state: CanvasState; retry: () => void } {
  const store = useDiagramStore()
  const [opening, openAgain] = useReducer((count: number) => count + 1, 0)
  const [attempt, layOutAgain] = useReducer((count: number) => count + 1, 0)
  const [picture, setPicture] = useState<Picture | null>(null)
  const [hasFailed, setHasFailed] = useState(false)
  const layout = useRef<LayoutClient | null>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: `opening` reads the diagram again after an error
  useEffect(() => openDiagram(diagramId), [diagramId, opening])

  useEffect(() => {
    // the texts were measured without the fonts of the app: the places are not the right ones
    const client = createLayout({ onFontsReady: layOutAgain })
    layout.current = client
    return () => client.close()
  }, [])

  // until the effect above has run, the store can still hold the diagram that was open before
  const isRead = store.diagramId === diagramId && store.status === 'ready'
  const diagram = isRead ? store.diagram : null
  const { revision, geometry: saved, previous } = store
  const isEmpty = diagram !== null && !diagram.components?.length && !diagram.groups?.length

  useEffect(() => {
    if (diagram) void loadIcons(diagram)
  }, [diagram])

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` asks for the same layout again
  useEffect(() => {
    if (!diagram) return
    const show = (geometry: Geometry, isRough = false) => {
      if (diagram.groups?.length) {
        return void replaceGroups(diagramId, revision, { diagram, geometry }, isRough).catch(() =>
          setHasFailed(true),
        )
      }
      setPicture({ diagram, geometry })
      setHasFailed(false)
    }
    if (isEmpty) {
      setPicture(null)
      setHasFailed(false)
      return
    }
    // only the layout writes it, and Rust keeps it for its own revision only
    if (saved) return show(JSON.parse(saved))

    let isOld = false
    const fail = () => {
      if (!isOld) setHasFailed(true)
    }
    const last = previous && { ...previous, geometry: JSON.parse(previous.geometry) }
    layout.current?.layout(diagram, revision, last).then((result) => {
      if (isOld) return
      if (!result.ok) return fail()
      show(result.geometry, result.isRough)
      if (result.isRough) return
      // not saved: the layout is computed again when the diagram is opened again
      commands.saveLayout(diagramId, revision, JSON.stringify(result.geometry)).catch(() => {})
    }, fail)
    return () => {
      isOld = true
    }
  }, [diagramId, diagram, isEmpty, revision, saved, previous, attempt])

  if (store.diagramId === diagramId && store.status === 'error') {
    return { state: { kind: 'unreadable', message: store.message }, retry: openAgain }
  }
  const state: CanvasState = isEmpty
    ? { kind: 'empty' }
    : picture || hasFailed
      ? { kind: 'shown', picture, hasFailed }
      : { kind: 'loading' }
  const retry = () => {
    // the message leaves while it tries, so that a second failure is seen
    setHasFailed(false)
    layOutAgain()
  }
  return { state, retry }
}
