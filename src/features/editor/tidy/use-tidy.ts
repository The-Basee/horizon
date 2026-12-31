import { useCallback, useEffect, useState } from 'react'
import type { Diagram, ItemId, Operation } from '@/ipc'
import { movedItems } from '@/layout/changes'
import { useDiagramStore } from '@/stores/diagram-store'
import { pinnedIn, tidyUp } from '../canvas/arrange'
import type { Picture } from '../canvas/to-flow'
import type { Save } from '../panel/hooks/use-save'

/** Up to this many pixels, nothing moved. */
const STILL = 4

/** A direction that the person chose: of the diagram, or of this group. */
type Turn = { group: ItemId | null; direction: string | null }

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
  const [turn, setTurn] = useState<Turn | null>(null)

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

  const turned = diagram && turn && isStill(diagram, turn) ? turn : null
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
    heldBack: diagram && turned ? pinnedIn(diagram, turned.group) : [],
    keepPins: useCallback(() => setTurn(null), []),
  }
}

function turnOf(operation: Operation): Turn | null {
  if (operation.op === 'set_diagram' && operation.direction)
    return { group: null, direction: operation.direction }
  if (operation.op === 'update_group' && operation.patch.direction !== undefined)
    return { group: operation.target, direction: operation.patch.direction }
  return null
}

/** After an undo, there is nothing to ask any more. */
function isStill({ direction, groups }: Diagram, turn: Turn): boolean {
  if (turn.group === null) return (direction ?? 'LR') === turn.direction
  const group = groups?.find(({ id }) => id === turn.group)
  return group !== undefined && (group.direction ?? null) === turn.direction
}
