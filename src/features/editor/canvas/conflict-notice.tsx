import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { fixPins, type PinConflict } from '@/layout/pin-conflicts'
import tokens from '../../../../docs/design/tokens.json'
import type { Save } from '../panel/hooks/use-save'
import { unpin } from './arrange'
import { Notice } from './notice'
import type { Picture } from './to-flow'

interface ConflictNoticeProps {
  picture: Picture
  conflict: PinConflict
  save: Save
  /** The button that had the focus is about to leave. */
  onDone: () => void
}

/** The pins stay as they are until the person chooses: a few of them move, or the layout takes them back. */
export function ConflictNotice({ picture, conflict, save, onDone }: ConflictNoticeProps) {
  const { diagram, geometry } = picture
  const { pinned } = conflict
  const moves = useMemo(() => fixPins(diagram, geometry, tokens), [diagram, geometry])
  const fix = () => {
    onDone()
    void save(moves.map(({ id, position }) => ({ op: 'pin', target: id, position })))
  }
  const release = () => {
    onDone()
    void save(unpin(diagram, pinned))
  }
  return (
    <Notice>
      <span className="min-w-0">
        {pinned.length === 1
          ? '1 pinned component is in the way'
          : `${pinned.length} pinned components are in the way`}
      </span>
      {moves.length > 0 ? (
        <Button variant="secondary" onClick={fix}>
          Fix
        </Button>
      ) : null}
      <Button variant="ghost" onClick={release}>
        Unpin
      </Button>
    </Notice>
  )
}
