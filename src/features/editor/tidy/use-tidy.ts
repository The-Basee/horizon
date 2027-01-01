import { useCallback, useEffect, useState } from 'react'
import type { ItemId, Operation } from '@/ipc'
import { movedItems } from '@/layout/changes'
import { useDiagramStore } from '@/stores/diagram-store'
import { pinnedIn, tidyUp } from '../canvas/arrange'
import type { Picture } from '../canvas/to-flow'
import type { Save } from '../panel/hooks/use-save'

/** Up to this many pixels, nothing moved. */
const STILL = 4

/** Tidy up, and what the person is told or asked about it. */
export function useTidy(picture: Picture | null, hasFailed: boolean, save: Save) {
  const diagram = useDiagramStore((state) => state.diagram)
  /** What the next Tidy up releases. `null` when none is asked for. */
  const [next, setNext] = useState<ItemId[] | null>(null)
  /** What was on the screen when the last one, or a new direction, was sent, until its places are there. */
  const [before, setBefore] = useState<{ picture: Picture; isTurn: boolean } | null>(null)
  const [done, setDone] = useState<{ picture: Picture; hasMoved: boolean; isTurn: boolean } | null>(
    null,
  )
  /** The direction that the person chose last. */
  const [turn, setTurn] = useState<string | null>(null)

  useEffect(() => {
    if (!diagram || !picture) return
    if (hasFailed) setBefore(null)
    // the places of the last change are not there yet
    else if (picture.diagram !== diagram || before?.picture === picture) return
    else if (before) {
      const moved = movedItems(before.picture.geometry, picture.geometry, STILL)
      setDone({ picture, hasMoved: moved.length > 0, isTurn: before.isTurn })
      setBefore(null)
    }
    if (!next) return
    setNext(null)
    setBefore({ picture, isTurn: false })
    void save(tidyUp(diagram, next)).then((isSaved) => {
      if (!isSaved) setBefore(null)
    })
  }, [diagram, picture, hasFailed, before, next, save])

  /** One that is asked for during another one waits for it. */
  const tidy = useCallback((released: ItemId[] = []) => {
    setNext((ids) => [...(ids ?? []), ...released])
  }, [])

  const saveTurn = useCallback<Save>(
    async (operations) => {
      const chosen = operations.map(turnOf).find((turn) => turn !== null)
      if (!chosen) return save(operations)
      if (picture) setBefore({ picture, isTurn: true })
      const isSaved = await save(operations)
      if (isSaved) setTurn(chosen)
      else setBefore(null)
      return isSaved
    },
    [picture, save],
  )

  // after an undo, there is nothing to ask any more
  const isTurned = turn !== null && (diagram?.direction ?? 'LR') === turn
  const last = done?.picture === picture ? done : null
  return {
    tidy,
    isTidying: before !== null,
    /** The picture is the one that Tidy up, or a new direction, made. */
    hasMoved: last?.hasMoved === true,
    isAlreadyTidy: last?.hasMoved === false && !last.isTurn,
    /** Saves, then asks about the pins when a direction changed. */
    saveTurn,
    /** The pins that a new direction did not move. */
    heldBack: diagram && isTurned ? pinnedIn(diagram) : [],
    keepPins: useCallback(() => setTurn(null), []),
  }
}

const turnOf = (operation: Operation) =>
  operation.op === 'set_diagram' ? (operation.direction ?? null) : null
