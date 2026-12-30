import { Button } from '@/components/ui/button'
import type { ProjectSummary } from '@/ipc'
import { loadKit, useKitStore } from '@/stores/kit-store'
import { Browser } from './browser'

interface KitProps {
  /** The project that was open last: icons are added to it. */
  project: ProjectSummary | null
}

/** The Kit page: everything that can be put in a diagram. */
export function Kit({ project }: KitProps) {
  const { list, failure } = useKitStore()
  if (list) return <Browser list={list} project={project} />
  return (
    <div className="flex h-full flex-col px-9 pt-7">
      <h1 className="font-semibold text-2xl">Kit</h1>
      {failure ? (
        <div className="mt-5 flex flex-col items-start gap-3">
          <p role="alert" className="text-destructive">
            {failure}
          </p>
          <Button variant="secondary" onClick={() => void loadKit(project?.id ?? null)}>
            Retry
          </Button>
        </div>
      ) : null}
    </div>
  )
}
