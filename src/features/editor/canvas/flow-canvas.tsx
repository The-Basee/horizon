import '@xyflow/react/style.css'
import { Background, type NodeChangeset, ReactFlow } from '@xyflow/react'
import { type RefObject, useMemo, useState } from 'react'
import type { ItemId } from '@/ipc'
import { SceneDefs } from '@/scene/scene-defs'
import { themes } from '@/scene/theme'
import tokens from '../../../../docs/design/tokens.json'
import { ComponentNode } from './component-node'
import { ConnectionEdge } from './connection-edge'
import { FrameNode } from './frame-node'
import { useMovement } from './hooks/use-movement'
import { Reveal } from './reveal'
import { SCENE_IDS } from './scene-ids'
import type { FlowNode, Picture } from './to-flow'
import { ViewControls } from './view-controls'
import { fitTo, SMALLEST_AT_OPENING, ZOOM } from './viewport'

const nodeTypes = { component: ComponentNode, frame: FrameNode }
const edgeTypes = { connection: ConnectionEdge }

/** The texts of React Flow also speak of deleting, which comes with E2.6. */
const TEXTS = {
  'node.a11yDescription.default': 'Press Enter to select it.',
  'edge.a11yDescription.default': '',
}

interface FlowCanvasProps {
  picture: Picture
  /** What the canvas fills, already on the screen: its size decides the first view. */
  pane: RefObject<HTMLDivElement | null>
  selection: ItemId[]
  onSelect: (selection: ItemId[]) => void
  /** A new item, to bring into view when it has its place. */
  newId: ItemId | null
  onRevealed: () => void
}

/**
 * Shows a picture that the person can move and zoom. Everything is always drawn: `onlyRenderVisibleElements`
 * hides an arrow when its two ends are out of view, even if its path is not.
 */
export function FlowCanvas({
  picture,
  pane,
  selection,
  onSelect,
  newId,
  onRevealed,
}: FlowCanvasProps) {
  const flow = useMovement(picture)
  const nodes = useMemo(
    () =>
      flow.nodes.map(
        (node): FlowNode =>
          selection.includes(node.id)
            ? { ...node, selected: true, ariaLabel: `${node.ariaLabel}, selected` }
            : node,
      ),
    [flow.nodes, selection],
  )
  const { bounds, boxes } = picture.geometry
  const newBox = newId ? boxes[newId] : undefined
  const [firstView] = useState(() => {
    const { clientWidth: width = 0, clientHeight: height = 0 } = pane.current ?? {}
    return fitTo(bounds, { width, height }, SMALLEST_AT_OPENING)
  })

  const handleNodesChange = (changes: NodeChangeset<FlowNode>) => {
    const selects = changes.getByType('select')
    if (selects.length === 0) return
    // an item that was removed does not come back selected
    const next = new Set(selection.filter((id) => flow.nodes.some((node) => node.id === id)))
    for (const { id, selected } of selects) {
      if (selected) next.add(id)
      else next.delete(id)
    }
    onSelect([...next])
  }

  return (
    <ReactFlow
      aria-label="Diagram"
      nodes={nodes}
      edges={flow.edges}
      onNodesChange={handleNodesChange}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      zIndexMode="manual"
      defaultViewport={firstView}
      minZoom={ZOOM.smallest}
      maxZoom={ZOOM.largest}
      panOnScroll
      panOnScrollSpeed={1}
      zoomOnDoubleClick={false}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      deleteKeyCode={null}
      selectionKeyCode={null}
      multiSelectionKeyCode="Shift"
      panActivationKeyCode={null}
      ariaLabelConfig={TEXTS}
      attributionPosition="bottom-left"
    >
      <svg aria-hidden className="absolute size-0">
        <SceneDefs theme={themes.dark} idPrefix={SCENE_IDS} />
      </svg>
      <Background
        gap={tokens.grid.size}
        size={tokens.grid.dot}
        color="var(--grid-dot)"
        bgColor="transparent"
      />
      <ViewControls bounds={bounds} />
      {newBox ? <Reveal rect={newBox} onDone={onRevealed} /> : null}
    </ReactFlow>
  )
}
