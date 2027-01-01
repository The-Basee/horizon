import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { IconButton } from '@/components/icon-button'
import { Button } from '@/components/ui/button'
import { CloudDialog } from '@/features/kit'
import type { AssetKey, CloudPack, Diagram } from '@/ipc'
import { useAssetStore } from '@/stores/asset-store'
import { Notice } from './notice'

const CLOUDS: Record<CloudPack['id'], string> = { aws: 'AWS', azure: 'Azure', gcp: 'Google Cloud' }

/** The icons whose message was closed: not said again until the app is opened again. */
const useClosed = create<{ keys: AssetKey[] }>(() => ({ keys: [] }))

interface MissingPacksProps {
  projectId: string
  diagram: Diagram
  /** What had the focus is gone. */
  onDone: () => void
}

/** Says which official pack to import, when a diagram from another computer has icons that are not here. */
export function MissingPacks({ projectId, diagram, onDone }: MissingPacksProps) {
  const missing = useAssetStore((state) => state.missing)
  const closed = useClosed((state) => state.keys)
  const [isImporting, setIsImporting] = useState(false)
  const wasImporting = useRef(false)
  useEffect(() => {
    // after the window left, or it would take the focus back
    if (wasImporting.current && !isImporting) onDone()
    wasImporting.current = isImporting
  }, [isImporting, onDone])

  const items = [...(diagram.components ?? []), ...(diagram.groups ?? [])]
  const used = new Set(items.map(({ icon }) => icon))
  const gone = missing.filter((key) => used.has(key) && cloudOf(key))
  const names = new Set(gone.map(cloudOf))
  const from = new Intl.ListFormat('en').format([...names].flatMap((name) => name ?? []))

  return (
    <>
      {gone.some((key) => !closed.includes(key)) ? (
        <Notice>
          <span className="min-w-0">
            {gone.length === 1
              ? `1 icon of ${from} is missing`
              : `${gone.length} icons of ${from} are missing`}
          </span>
          <Button variant="secondary" onClick={() => setIsImporting(true)}>
            {names.size === 1 ? 'Import the official pack' : 'Import the official packs'}
          </Button>
          <IconButton
            icon={X}
            label="Close"
            onClick={() => {
              useClosed.setState({ keys: [...closed, ...gone] })
              onDone()
            }}
          />
        </Notice>
      ) : null}
      {/* it stays when the icons arrive, to say what was added */}
      {isImporting ? (
        <CloudDialog projectId={projectId} onClose={() => setIsImporting(false)} />
      ) : null}
    </>
  )
}

/** `aws:aws-lambda` is "AWS". The other icons are in the app, or in the folder of the project. */
function cloudOf(key: AssetKey): string | undefined {
  return Object.entries(CLOUDS).find(([id]) => key.startsWith(`${id}:`))?.[1]
}
