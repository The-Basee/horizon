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
import { drawnPicture } from '@/lib/drawn-picture'
import { SceneDefs } from '@/scene/scene-defs'
import { wholeBounds } from '@/scene/scene-file'
import { themes } from '@/scene/theme'
import { useDrawingStore } from '@/stores/drawing-store'
import tokens from '../../../../docs/design/tokens.json'
import { DrawLayer } from '../draw/draw-layer'
import { rectOf } from '../draw/item-at'
import { selectMark, takeTool } from '../draw/tool-store'
import { GroupOutline } from '../groups/group-outline'
import type { Link, Save } from '../panel/hooks/use-save'
import { tidyUp } from './arrange'
import { ComponentNode } from './component-node'
import { ConnectionEdge } from './connection-edge'
import { FrameNode } from './frame-node'
import { useArrange } from './hooks/use-arrange'
import { useLinkKeys } from './hooks/use-link-keys'
import { useMovement } from './hooks/use-movement'
import { RenameInPlace } from './rename-in-place'
import { Reveal } from './reveal'
import { SCENE_IDS } from './scene-ids'
import { Surroundings } from './surroundings'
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
  /** The item whose name or label is written on the canvas. */
  renaming: ItemId | null
  onRename: (id: ItemId | null) => void
  save: Save
  link: Link
}

/**
 * Shows a picture that the person can move and zoom. Everything is always drawn: `onlyRenderVisibleElements`
 * hides an arrow when its two ends are out of view, even if its path is not.
 */
export function FlowCanvas({
  picture: saved,
  pane,
  selection,
  onSelect,
  newId,
  onRevealed,
  renaming,
  onRename,
  save,
  link,
}: FlowCanvasProps) {
  const endRenaming = useCallback(
    (isWithKey: boolean) => {
      onRename(null)
      if (isWithKey) pane.current?.focus()
    },
    [pane, onRename],
  )
  const {
    shown: picture,
    isMoving,
    target,
    handlers,
  } = useArrange({ picture: saved, selection, save })
  const flow = useMovement(picture, isMoving)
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
  const marks = useDrawingStore((state) => state.marks)
  const drawn = useMemo(() => drawnPicture(picture, marks), [picture, marks])
  const bounds = useMemo(() => wholeBounds(drawn), [drawn])
  const arranged = tidyUp(saved.diagram)
  const targetRect = target ? rectOf(picture.geometry, target) : undefined
  const newBox = newId ? rectOf(picture.geometry, newId) : undefined
  const [opening] = useState(() => {
    const { clientWidth: width = 0, clientHeight: height = 0 } = pane.current ?? {}
    const size = { width, height }
    return { size, view: fitTo(bounds, size, SMALLEST_AT_OPENING) }
  })

  const leaveSelection = useCallback(() => onSelect([]), [onSelect])
  const handleLink = async (from: ItemId, to: ItemId) => {
    takeTool('select')
    const id = await link(from, to)
    if (!id) return
    onSelect([id])
    // its label comes first, and can stay empty
    onRename(id)
  }
  const handleKeyDown = useLinkKeys({
    diagram: picture.diagram,
    selection,
    save,
    onDeleted: leaveSelection,
    onLink: handleLink,
  })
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
      className="fade-in animate-in duration-250 ease-out"
      nodes={nodes}
      edges={edges}
      onNodesChange={(changes) => handleSelects(changes.getByType('select'))}
      onEdgesChange={(changes) => handleSelects(changes.getByType('select'))}
      onPaneClick={() => selectMark(null)}
      onNodeDoubleClick={(_, { id }) => onRename(id)}
      onEdgeDoubleClick={(_, { id }) => onRename(id)}
      onKeyDownCapture={handleKeyDown}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      zIndexMode="manual"
      defaultViewport={opening.view}
      minZoom={ZOOM.smallest}
      maxZoom={ZOOM.largest}
      panOnScroll
      panOnScrollSpeed={1}
      zoomOnDoubleClick={false}
      nodeDragThreshold={4}
      {...handlers}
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
      <Surroundings {...drawn} />
      <DrawLayer
        picture={picture}
        onTake={leaveSelection}
        onLink={handleLink}
        onWriteOn={onRename}
      />
      <ViewControls
        bounds={bounds}
        openedAt={opening.size}
        onTidyUp={arranged.length > 0 ? () => void save(arranged) : null}
      />
      {target && targetRect ? <GroupOutline key={target} rect={targetRect} /> : null}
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
