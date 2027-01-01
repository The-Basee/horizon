import { cn } from 'cn'
import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { Choices } from '@/ipc'
import { keysOf } from '@/lib/shortcuts'
import { pageOf, SceneFile } from '@/scene/scene-file'
import { useAssetStore } from '@/stores/asset-store'
import { Choice } from './choice'
import type { useExport } from './hooks/use-export'
import type { Drawn } from './lib/crop'
import { missingIcons } from './lib/missing-icons'
import { OutcomeLine } from './outcome-line'

const SIZES = ['1', '2', '3'] as const

interface ExportDialogProps {
  picture: Drawn
  /** Why the picture cannot be made now. */
  wait: string | null
  /** The connections of the selection that are not in the picture. */
  leftOut: number
  include: 'everything' | 'selection'
  hasSelection: boolean
  onInclude: (include: 'everything' | 'selection') => void
  choices: Choices
  onChoose: (choices: Choices) => void
  work: ReturnType<typeof useExport>
  onClose: () => void
}

/** What the picture will be, and what can be chosen about it. */
export function ExportDialog(props: ExportDialogProps) {
  const { picture, wait, leftOut, include, hasSelection, onInclude } = props
  const { choices, onChoose, work, onClose } = props
  const { format, size, has_sky } = choices
  const { assets, missing } = useAssetStore()
  const warning = missingIcons(picture.diagram, missing)
  const page = pageOf(picture)
  const isPng = format === 'png'
  const pixels = [page.w, page.h].map((side) => Math.round(side * size)).join(' × ')
  const isStopped = work.isWorking || wait !== null

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        showCloseButton={false}
        className="h-138 max-h-[calc(100%-2rem)] grid-cols-[minmax(0,1fr)_300px] gap-0 overflow-hidden border bg-background p-0 ring-0 sm:max-w-[min(1000px,calc(100%-2rem))]"
      >
        <div
          role="img"
          aria-label="Preview"
          className={cn(
            'flex min-h-0 items-center justify-center p-1 [&>svg]:max-h-full [&>svg]:max-w-full',
            has_sky ? 'bg-night-sky' : 'bg-chequer',
          )}
        >
          <SceneFile {...picture} theme="dark" assets={assets} background="none" />
        </div>
        <div className="flex min-h-0 flex-col gap-4.5 overflow-y-auto border-s px-6 py-6">
          <DialogTitle className="font-semibold text-2xl leading-7.5">Export</DialogTitle>
          <DialogDescription className="sr-only">
            Choose how the picture will be, then copy it or save it. {warning}
          </DialogDescription>
          <Choice
            label="Format"
            options={[
              { value: 'png', label: 'PNG' },
              { value: 'svg', label: 'SVG' },
              { value: 'pdf', label: 'PDF' },
            ]}
            selected={format}
            onSelect={(format) => onChoose({ ...choices, format })}
          />
          <Choice
            label="Size"
            options={SIZES.map((value) => ({ value, label: `${value}×` }))}
            selected={SIZES[size - 1] ?? '2'}
            onSelect={(size) => onChoose({ ...choices, size: Number(size) })}
          />
          <Choice
            label="Background"
            options={[
              { value: 'sky', label: 'Night sky' },
              { value: 'none', label: 'None' },
            ]}
            selected={has_sky ? 'sky' : 'none'}
            onSelect={(background) => onChoose({ ...choices, has_sky: background === 'sky' })}
          />
          <Choice
            label="Include"
            options={[
              { value: 'everything', label: 'Everything' },
              {
                value: 'selection',
                label: 'Selection',
                isDisabled: !hasSelection,
                hint: hasSelection ? undefined : 'Select something on the canvas first',
              },
            ]}
            selected={include}
            onSelect={onInclude}
          />
          <div
            role="status"
            className="flex min-h-14 shrink-0 grow flex-col items-start gap-1.5 text-muted-foreground text-xs"
          >
            {warning ? <span className="wrap-anywhere text-foreground">{warning}</span> : null}
            {work.outcome ? (
              <OutcomeLine outcome={work.outcome} onShow={work.show} />
            ) : (
              <>
                <span>
                  {wait ??
                    (isPng ? `${pixels} pixels` : 'Sharp at every size. The size is for images.')}
                </span>
                {leftOut > 0 ? (
                  <span>
                    {leftOut === 1 ? '1 connection leaves' : `${leftOut} connections leave`} the
                    selection and {leftOut === 1 ? 'is' : 'are'} not in the picture.
                  </span>
                ) : null}
              </>
            )}
          </div>
          <Button
            variant="secondary"
            disabled={isStopped}
            title={`Everything at 2×, without this window: ${keysOf('copyImage')}`}
            onClick={() => work.copy(picture, choices)}
          >
            <Copy />
            Copy as image
          </Button>
          <Button disabled={isStopped} onClick={() => work.save(picture, choices)}>
            Export {format.toUpperCase()}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
