import { useViewportStore } from '@xyflow/react'
import { type Attached, pointOn, type Target } from '@/scene/attach'
import { figurePath } from '@/scene/mark-path'

interface TargetOutlineProps {
  target: Target
  attached: Attached
}

/** The shape or the item that an arrow holds on to, with a dot where it does. */
export function TargetOutline({ target, attached }: TargetOutlineProps) {
  const zoom = useViewportStore(({ transform }) => transform[2])
  const { x, y } = pointOn(target, attached.at)
  return (
    <g data-testid="link-end" className="pointer-events-none">
      <path
        d={figurePath(target)}
        strokeWidth={Math.max(3, 2 / zoom)}
        className="fill-none stroke-sky"
      />
      <circle cx={x} cy={y} r={5 / zoom} className="fill-sky" />
    </g>
  )
}
