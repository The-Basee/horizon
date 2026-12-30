import { Handle, Position } from '@xyflow/react'

/** React Flow draws no arrow without a handle at each end. Ours have their own path, so nobody sees these. */
export function HiddenHandles() {
  return (
    <>
      <Handle type="source" position={Position.Right} isConnectable={false} className="invisible" />
      <Handle type="target" position={Position.Left} isConnectable={false} className="invisible" />
    </>
  )
}
