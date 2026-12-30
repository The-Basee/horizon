import '@xyflow/react/style.css'
import { Background, ReactFlow } from '@xyflow/react'
import { type RefObject, useState } from 'react'
import { SceneDefs } from '@/scene/scene-defs'
import { themes } from '@/scene/theme'
import tokens from '../../../../docs/design/tokens.json'
import { ComponentNode } from './component-node'
import { ConnectionEdge } from './connection-edge'
import { FrameNode } from './frame-node'
import { useMovement } from './hooks/use-movement'
import { SCENE_IDS } from './scene-ids'
import type { Picture } from './to-flow'
import { ViewControls } from './view-controls'
import { fitTo, SMALLEST_AT_OPENING, ZOOM } from './viewport'

const nodeTypes = { component: ComponentNode, frame: FrameNode }
const edgeTypes = { connection: ConnectionEdge }

/** The texts of React Flow speak of selecting and deleting, which come with E2.6. */
const TEXTS = {
  'node.a11yDescription.default': '',
  'edge.a11yDescription.default': '',
}

interface FlowCanvasProps {
  picture: Picture
  /** What the canvas fills, already on the screen: its size decides the first view. */
  pane: RefObject<HTMLDivElement | null>
}

/**
 * Shows a picture that the person can move and zoom. Everything is always drawn: `onlyRenderVisibleElements`
 * hides an arrow when its two ends are out of view, even if its path is not.
 */
export function FlowCanvas({ picture, pane }: FlowCanvasProps) {
  const { nodes, edges } = useMovement(picture)
  const { bounds } = picture.geometry
  const [firstView] = useState(() => {
    const { clientWidth: width = 0, clientHeight: height = 0 } = pane.current ?? {}
    return fitTo(bounds, { width, height }, SMALLEST_AT_OPENING)
  })

  return (
    <ReactFlow
      aria-label="Diagram"
      nodes={nodes}
      edges={edges}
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
      elementsSelectable={false}
      edgesFocusable={false}
      deleteKeyCode={null}
      selectionKeyCode={null}
      multiSelectionKeyCode={null}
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
    </ReactFlow>
  )
}
