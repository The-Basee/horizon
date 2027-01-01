import { X } from 'lucide-react'
import { useState } from 'react'
import { IconButton } from '@/components/icon-button'
import { Notice } from './notice'

/** With more, a picture is hard to read (E-07). */
const MOST = 100

interface SplitNoticeProps {
  /** How many components the diagram has. */
  count: number
  onClose: () => void
}

/** Proposes to split a very large diagram, until it is closed or the diagram is opened again. */
export function SplitNotice({ count, onClose }: SplitNoticeProps) {
  const [isClosed, setIsClosed] = useState(false)
  if (count <= MOST || isClosed) return null
  return (
    <Notice>
      <span className="min-w-0">
        {count} components are hard to read in one picture. Split them into several projects.
      </span>
      <IconButton
        icon={X}
        label="Close"
        onClick={() => {
          setIsClosed(true)
          onClose()
        }}
      />
    </Notice>
  )
}
