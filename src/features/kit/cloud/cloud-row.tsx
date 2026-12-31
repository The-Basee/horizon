import { ExternalLink, FileArchive } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { CloudPack } from '@/ipc'

interface CloudRowProps {
  cloud: CloudPack
  isBusy: boolean
  onOpenPage: () => void
  onChoose: () => void
}

/** A cloud, the terms of its icons, and the two steps that add them. */
export function CloudRow({ cloud, isBusy, onOpenPage, onChoose }: CloudRowProps) {
  const { name, terms, icons } = cloud
  return (
    <li className="flex flex-col gap-2.5 border-t py-3.5 first:border-t-0">
      <div className="flex items-baseline gap-2">
        <h3 className="flex-1 font-medium">{name}</h3>
        <span className="text-muted-foreground text-xs">
          {icons === 0 ? 'Not added yet' : `${icons} icons`}
        </span>
      </div>
      <p className="text-muted-foreground">{terms}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" aria-label={`Open the page of ${name}`} onClick={onOpenPage}>
          <ExternalLink />
          Open the official page
        </Button>
        <Button
          variant="secondary"
          disabled={isBusy}
          aria-label={`Choose the ZIP of ${name}`}
          onClick={onChoose}
        >
          <FileArchive />
          Choose the downloaded ZIP
        </Button>
      </div>
    </li>
  )
}
