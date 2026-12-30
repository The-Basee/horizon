import { Button } from '@/components/ui/button'

interface NothingProps {
  /** Empty while browsing. */
  searched: string
  tabName: string
  hasProject: boolean
  /** Without it, everything was searched. */
  onSearchEverywhere?: () => void
}

/** In the place of the icons, when there is none. */
export function Nothing({ searched, tabName, hasProject, onSearchEverywhere }: NothingProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1 p-9 text-center">
      <h2 className="wrap-anywhere font-semibold text-base">
        {searched ? `No icon matches "${searched}"` : 'No icon of yours yet'}
      </h2>
      {searched ? (
        onSearchEverywhere ? (
          <>
            <p className="text-muted-foreground">This looked in {tabName} only.</p>
            <Button variant="secondary" className="mt-2" onClick={onSearchEverywhere}>
              Search everywhere
            </Button>
          </>
        ) : (
          <p className="text-muted-foreground">Try another name.</p>
        )
      ) : (
        <p className="text-muted-foreground">
          {hasProject
            ? 'The icons you add to this project are listed here.'
            : 'Open a project to see the icons you added to it.'}
        </p>
      )}
    </div>
  )
}
