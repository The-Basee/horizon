import '@xyflow/react/style.css'
import { Background, ReactFlow, type ReactFlowInstance, useKeyPress } from '@xyflow/react'
import {
  type Dispatch,
  type MouseEvent,
  type RefObject,
  type SetStateAction,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { ItemId } from '@/ipc'
import { drawnPicture } from '@/lib/drawn-picture'
import { isMac } from '@/lib/platform'
import { SceneDefs } from '@/scene/scene-defs'
import { wholeBounds } from '@/scene/scene-file'
import { themes } from '@/scene/theme'
import { useDrawingStore } from '@/stores/drawing-store'
import tokens from '../../../../docs/design/tokens.json'
import { AgentOutlines } from '../agent-changes/agent-outlines'
import { DrawLayer } from '../draw/draw-layer'
import { rectOf } from '../draw/item-at'
import { selectMark, takeTool, useToolStore } from '../draw/tool-store'
import { writeAt } from '../draw/write-at'
import type { Link, Save } from '../panel/hooks/use-save'
import { FitAfterTidy } from '../tidy/fit-after-tidy'
import { pinnedIn } from './arrange'
import { ComponentNode } from './component-node'
import { ConflictOutline } from './conflict-outline'
import { ConnectionEdge } from './connection-edge'
import { FullText } from './full-text'
import { useArrange } from './hooks/use-arrange'
import { useLinkKeys } from './hooks/use-link-keys'
import { useMovement } from './hooks/use-movement'
import { usePinKey } from './hooks/use-pin-key'
import { useResize } from './hooks/use-resize'
import { LogoHandles } from './logo-handles'
import { RenameInPlace } from './rename-in-place'
import { Reveal } from './reveal'
import { SCENE_IDS } from './scene-ids'
import { SelectionBox } from './selection-box'
import { Surroundings } from './surroundings'
import type { ConnectionEdge as FlowEdge, FlowNode, Picture } from './to-flow'
import { ViewControls } from './view-controls'
import { fitTo, SMALLEST_AT_OPENING, ZOOM } from './viewport'
import { WantedItem } from './wanted-item'

const nodeTypes = { component: ComponentNode }
const edgeTypes = { connection: ConnectionEdge }

/** The texts of React Flow also speak of keys that Horizon does not have. */
const TEXTS = {
  'node.a11yDescription.default': 'Press Enter to select it.',
  'edge.a11yDescription.default': '',
}

/** The wheel of the mouse, pressed: it moves the board with any tool. */
const MIDDLE_BUTTON = [1]

/** Held, a box can start on a component too. */
const BOX_KEY = isMac ? 'Meta' : 'Control'

interface FlowCanvasProps {
  picture: Picture
  /** What the canvas fills, already on the screen: its size decides the first view. */
  pane: RefObject<HTMLDivElement | null>
  selection: ItemId[]
  /** What touches because of the pins. */
  conflicting: ItemId[]
  onSelect: Dispatch<SetStateAction<ItemId[]>>
  /** A new item, to bring into view when it has its place. */
  newId: ItemId | null
  onRevealed: () => void
  /** The item whose name or label is written on the canvas. */
  renaming: ItemId | null
  onRename: (id: ItemId | null) => void
  save: Save
  link: Link
  /** Places everything again, and releases these. */
  onTidyUp: (released?: ItemId[]) => void
  isTidying: boolean
  /** The picture is a new one, that Tidy up or a new direction made. */
  isTidied: boolean
}

/**
 * Shows a picture that the person can move and zoom. Everything is always drawn: `onlyRenderVisibleElements`
 * hides an arrow when its two ends are out of view, even if its path is not.
 */
export function FlowCanvas({
  picture: saved,
  pane,
  selection,
  conflicting,
  onSelect,
  newId,
  onRevealed,
  renaming,
  onRename,
  save,
  link,
  onTidyUp,
  isTidying,
  isTidied,
}: FlowCanvasProps) {
  const endRenaming = useCallback(
    (isWithKey: boolean) => {
      onRename(null)
      if (isWithKey) pane.current?.focus()
    },
    [pane, onRename],
  )
  const {
    shown: arranged,
    isMoving,
    marksBy,
    handlers,
  } = useArrange({ picture: saved, selection, save })
  const {
    shown: picture,
    drag: dragCorner,
    box: logoBox,
  } = useResize({ picture: arranged, selection, save })
  const flow = useMovement(picture, isMoving, isTidying)
  usePinKey(saved, selection, save)
  const isSpaceDown = useKeyPress('Space', { target: window, preventDefault: false })
  const isHand = useToolStore(({ tool }) => tool === 'hand' || (tool === 'select' && isSpaceDown))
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
  const board = useRef<ReactFlowInstance<FlowNode, FlowEdge>>(null)
  const marks = useDrawingStore((state) => state.marks)
  const drawn = useMemo(() => drawnPicture(picture, marks), [picture, marks])
  const bounds = useMemo(() => wholeBounds(drawn), [drawn])
  const pinned = pinnedIn(saved.diagram)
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
  const handleKeyDown = useLinkKeys(handleLink)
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

  /** On an empty place, it writes there. */
  const handleDoubleClick = ({ target, clientX, clientY }: MouseEvent) => {
    if (isHand || !(target as Element).classList.contains('react-flow__pane')) return
    const at = board.current?.screenToFlowPosition({ x: clientX, y: clientY })
    if (at) writeAt(at)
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
      onNodeClick={({ shiftKey }, { id }) => {
        // React Flow leaves the others selected. The end of a drag is not a click
        if (!shiftKey && selection.length > 1) onSelect([id])
      }}
      onNodeDoubleClick={(_, { id }) => onRename(id)}
      onEdgeDoubleClick={(_, { id }) => onRename(id)}
      onKeyDownCapture={handleKeyDown}
      onDoubleClick={handleDoubleClick}
      onInit={(instance) => {
        board.current = instance
      }}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      zIndexMode="manual"
      defaultViewport={opening.view}
      minZoom={ZOOM.smallest}
      maxZoom={ZOOM.largest}
      selectionOnDrag
      panOnDrag={isHand || MIDDLE_BUTTON}
      panOnScroll
      panOnScrollSpeed={1}
      zoomOnDoubleClick={false}
      nodeDragThreshold={4}
      {...handlers}
      nodesConnectable={false}
      edgesFocusable={false}
      deleteKeyCode={null}
      selectionKeyCode={BOX_KEY}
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
      <SelectionBox picture={picture} selection={selection} onSelect={onSelect} />
      <DrawLayer
        picture={picture}
        isHand={isHand}
        movedBy={marksBy}
        onTake={leaveSelection}
        onLink={handleLink}
        onWriteOn={onRename}
      />
      <ViewControls
        bounds={bounds}
        openedAt={opening.size}
        onTidyUp={saved.diagram.components?.length ? () => onTidyUp() : null}
        onRelease={pinned.length > 0 ? () => onTidyUp(pinned) : null}
      />
      <AgentOutlines geometry={picture.geometry} />
      <WantedItem geometry={picture.geometry} onSelect={onSelect} />
      {isMoving ? null : <ConflictOutline geometry={picture.geometry} items={conflicting} />}
      <FullText picture={picture} pane={pane} isMoving={isMoving} renaming={renaming} />
      {renaming ? (
        <RenameInPlace
          key={renaming}
          geometry={picture.geometry}
          id={renaming}
          save={save}
          onDone={endRenaming}
        />
      ) : null}
      {logoBox && !isMoving && !isHand && !renaming ? (
        <LogoHandles box={logoBox} onDrag={dragCorner} />
      ) : null}
      {isTidied ? <FitAfterTidy bounds={bounds} /> : null}
      {newBox ? <Reveal rect={newBox} onDone={onRevealed} /> : null}
    </ReactFlow>
  )
}
