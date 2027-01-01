import { Copy, Download, Workflow, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { IconButton } from '@/components/icon-button'
import { Button } from '@/components/ui/button'
import type { Diagram } from '@/ipc'
import type { Geometry } from '@/layout'
import { drawnPicture } from '@/lib/drawn-picture'
import { asksFor } from '@/lib/shortcuts'
import { useAssetStore } from '@/stores/asset-store'
import { type Command, useCommands } from '@/stores/command-store'
import { useDrawingStore } from '@/stores/drawing-store'
import { ExportDialog } from './export-dialog'
import { useChoices } from './hooks/use-choices'
import { useExport } from './hooks/use-export'
import { crop, isBlank } from './lib/crop'
import { missingIcons } from './lib/missing-icons'
import { OutcomeLine } from './outcome-line'

interface ExportProps {
  /** What is on the canvas. `null` until it can be shown. */
  picture: { diagram: Diagram; geometry: Geometry } | null
  /** False while the picture is older than the diagram. */
  isCurrent: boolean
  /** The items and the marks that are selected. */
  chosen: string[]
}

/** The button that opens the choices, and the image that is copied without them. */
export function Export({ picture, isCurrent, chosen }: ExportProps) {
  const { marks, status } = useDrawingStore()
  const { choices, choose } = useChoices()
  const work = useExport()
  const [isOpen, setIsOpen] = useState(false)
  const [include, setInclude] = useState<'everything' | 'selection'>('everything')

  const whole = useMemo(
    () => (picture && status !== 'loading' ? drawnPicture(picture, marks) : null),
    [picture, marks, status],
  )
  const part = useMemo(() => {
    if (!isOpen || !whole) return null
    const { leftOut, ...cropped } = crop(whole, chosen)
    if (isBlank(cropped)) return null
    return { leftOut, picture: { ...drawnPicture(cropped, cropped.marks), heading: undefined } }
  }, [isOpen, whole, chosen])
  const isReady = whole !== null && !isBlank(whole)
  const wait =
    status === 'error'
      ? 'The drawing could not be read, so the picture would not be whole.'
      : isCurrent
        ? null
        : 'The last changes do not have their place yet.'

  const open = () => {
    work.say(null)
    setInclude('everything')
    setIsOpen(true)
  }
  const copy = () => {
    if (!whole || !isReady || work.isWorking) return
    if (wait) work.say({ text: wait, isProblem: true })
    else {
      const { missing } = useAssetStore.getState()
      // the dialog already says it, of the same picture
      const isSaid = isOpen && !isPart
      void work.copy(
        whole,
        { ...choices, size: 2 },
        isSaid ? null : missingIcons(whole.diagram, missing),
      )
    }
  }
  // the listener and the commands stay, and do what the last drawing knows
  const latest = useRef({ open, copy, copyMermaid: () => {} })
  useEffect(() => {
    latest.current = {
      open,
      copy,
      copyMermaid: () => void (whole && !work.isWorking && work.copyMermaid(whole)),
    }
  })

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!asksFor(event, 'copyImage')) return
      event.preventDefault()
      if (!event.repeat) latest.current.copy()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useCommands(
    useMemo<Command[]>(() => {
      if (!isReady) return []
      const command = (id: 'open' | 'copy' | 'copyMermaid', label: string, icon: Command['icon']) =>
        ({ id, label, icon, group: 'Actions', run: () => latest.current[id]() }) as const
      return [
        command('open', 'Export', Download),
        { ...command('copy', 'Copy as image', Copy), shortcut: 'copyImage' },
        command('copyMermaid', 'Copy as Mermaid', Workflow),
      ]
    }, [isReady]),
  )

  const isPart = include === 'selection' && part !== null
  return (
    <>
      <Button disabled={!isReady} onClick={open}>
        <Download />
        <span className="max-md:sr-only">Export</span>
      </Button>
      {isOpen && whole ? (
        <ExportDialog
          picture={isPart ? part.picture : whole}
          leftOut={isPart ? part.leftOut : 0}
          wait={wait}
          include={isPart ? 'selection' : 'everything'}
          hasSelection={part !== null}
          onInclude={(next) => {
            work.say(null)
            setInclude(next)
          }}
          choices={choices}
          onChoose={(next) => {
            work.say(null)
            choose(next)
          }}
          work={work}
          onClose={() => {
            work.say(null)
            setIsOpen(false)
          }}
        />
      ) : null}
      {/* always there, so that a screen reader says the text when it arrives */}
      <div
        role="status"
        className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex justify-center px-4 font-normal"
      >
        {work.outcome && !isOpen ? (
          <div className="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl border bg-popover py-1.5 ps-4 pe-1.5 shadow-lg">
            <OutcomeLine outcome={work.outcome} onShow={work.show} />
            <IconButton icon={X} label="Close" onClick={() => work.say(null)} />
          </div>
        ) : null}
      </div>
    </>
  )
}
