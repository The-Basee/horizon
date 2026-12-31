import '@xyflow/react/style.css'
import { Background, ReactFlow } from '@xyflow/react'
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useCallback,
  useMemo,
  useState,
} from 'react'
import type { ItemId } from '@/ipc'
import { markTextWidth } from '@/lib/mark-text-width'
import { boundsOf, union } from '@/scene/mark-bounds'
import { SceneDefs } from '@/scene/scene-defs'
import { themes } from '@/scene/theme'
import { useDrawingStore } from '@/stores/drawing-store'
import tokens from '../../../../docs/design/tokens.json'
import { DrawLayer } from '../draw/draw-layer'
import { selectMark } from '../draw/tool-store'
import type { Save } from '../panel/hooks/use-save'
import { ComponentNode } from './component-node'
import { ConnectionEdge } from './connection-edge'
import { FrameNode } from './frame-node'
import { useMovement } from './hooks/use-movement'
import { RenameInPlace } from './rename-in-place'
import { Reveal } from './reveal'
import { SCENE_IDS } from './scene-ids'
import type { ConnectionEdge as FlowEdge, FlowNode, Picture } from './to-flow'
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
  onSelect: Dispatch<SetStateAction<ItemId[]>>
  /** A new item, to bring into view when it has its place. */
  newId: ItemId | null
  onRevealed: () => void
  save: Save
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
  save,
}: FlowCanvasProps) {
  const [renaming, setRenaming] = useState<ItemId | null>(null)
  const endRenaming = useCallback(
    (isWithKey: boolean) => {
      setRenaming(null)
      if (isWithKey) pane.current?.focus()
    },
    [pane],
  )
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
  const edges = useMemo(
    () =>
      flow.edges.map(
        (edge): FlowEdge =>
          selection.includes(edge.id)
            ? { ...edge, selected: true, ariaLabel: `${edge.ariaLabel}, selected` }
            : edge,
      ),
    [flow.edges, selection],
  )
  const { boxes } = picture.geometry
  const marks = useDrawingStore((state) => state.marks)
  const bounds = useMemo(() => {
    const { bounds } = picture.geometry
    const drawn = marks.map((mark) => boundsOf(mark, markTextWidth))
    // an empty diagram has no size
    return union(bounds.w > 0 ? [bounds, ...drawn] : drawn) ?? bounds
  }, [picture, marks])
  const newBox = newId ? boxes[newId] : undefined
  const [opening] = useState(() => {
    const { clientWidth: width = 0, clientHeight: height = 0 } = pane.current ?? {}
    const size = { width, height }
    return { size, view: fitTo(bounds, size, SMALLEST_AT_OPENING) }
  })

  const leaveSelection = useCallback(() => onSelect([]), [onSelect])
  const handleSelects = (selects: { id: string; selected: boolean }[]) => {
    if (selects.length === 0) return
    const { nodes, edges } = flow
    if (selects.some(({ selected }) => selected)) selectMark(null)
    // from the last selection and not from this drawing: one click tells the nodes, then the arrows
    onSelect((selection) => {
      // an item that was removed does not come back selected
      const next = new Set(
        selection.filter((id) => [...nodes, ...edges].some((item) => item.id === id)),
      )
      for (const { id, selected } of selects) {
        if (selected) next.add(id)
        else next.delete(id)
      }
      return [...next]
    })
  }

  return (
    <ReactFlow
      aria-label="Diagram"
      nodes={nodes}
      edges={edges}
      onNodesChange={(changes) => handleSelects(changes.getByType('select'))}
      onEdgesChange={(changes) => handleSelects(changes.getByType('select'))}
      onPaneClick={() => selectMark(null)}
      onNodeDoubleClick={(_, { id }) => setRenaming(id)}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      zIndexMode="manual"
      defaultViewport={opening.view}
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
      <DrawLayer onTake={leaveSelection} />
      <ViewControls bounds={bounds} openedAt={opening.size} />
      {renaming ? (
        <RenameInPlace
          key={renaming}
          geometry={picture.geometry}
          id={renaming}
          save={save}
          onDone={endRenaming}
        />
      ) : null}
      {newBox ? <Reveal rect={newBox} onDone={onRevealed} /> : null}
    </ReactFlow>
  )
}
