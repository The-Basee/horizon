import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { IconButton } from '@/components/icon-button'
import { Button } from '@/components/ui/button'
import type { ItemId } from '@/ipc'
import { Notice } from '../canvas/notice'

const SHOWN_MS = 3000

/** Says for a moment that Tidy up had nothing to move. */
export function AlreadyTidy() {
  const [isShown, setIsShown] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setIsShown(false), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [])
  return isShown ? (
    <Notice>
      <span className="pe-2.5">Already tidy</span>
    </Notice>
  ) : null
}

interface TidyProposalProps {
  onTidyUp: () => void
  onClose: () => void
}

/** After many small changes, when a whole layout would be much easier to read. */
export function TidyProposal({ onTidyUp, onClose }: TidyProposalProps) {
  return (
    <Notice>
      <span className="min-w-0">Many arrows cross each other now</span>
      <Button variant="secondary" onClick={onTidyUp}>
        Tidy up
      </Button>
      <IconButton icon={X} label="Close" onClick={onClose} />
    </Notice>
  )
}

interface PinQuestionProps {
  pinned: ItemId[]
  onKeep: () => void
  onUnpin: () => void
}

/** After a change of direction: what is pinned did not follow it. */
export function PinQuestion({ pinned, onKeep, onUnpin }: PinQuestionProps) {
  return (
    <Notice>
      <span className="min-w-0">
        {pinned.length === 1
          ? '1 pinned component stayed in place'
          : `${pinned.length} pinned components stayed in place`}
      </span>
      <Button variant="secondary" onClick={onKeep}>
        Keep pins
      </Button>
      <Button variant="ghost" onClick={onUnpin}>
        Unpin all
      </Button>
    </Notice>
  )
}
