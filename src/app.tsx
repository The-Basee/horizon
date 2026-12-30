import { LayoutTemplate, Shapes } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CommandMenu } from '@/components/command-menu'
import { type Place, Sidebar } from '@/components/sidebar'
import { Button } from '@/components/ui/button'
import { WindowSky } from '@/components/window-sky'
import { Splash } from '@/features/home'
import { type AppInfo, commands } from '@/ipc'
import { type Command, useCommandStore, useCommands } from '@/stores/command-store'

export function App() {
  const [place, setPlace] = useState<Place>('home')
  const setIsSearchOpen = useCommandStore((state) => state.setIsOpen)
  const [isReady, setIsReady] = useState(false)
  const [isSplashOpen, setIsSplashOpen] = useState(true)
  const closeSplash = useCallback(() => setIsSplashOpen(false), [])

  // An answer or a refusal: either way the core has spoken, and the page behind the splash shows which.
  useEffect(() => {
    const handleAnswer = () => setIsReady(true)
    commands.appInfo().then(handleAnswer, handleAnswer)
  }, [])

  useCommands(
    useMemo<Command[]>(
      () => [
        {
          id: 'go-home',
          label: 'Home',
          group: 'Go to',
          icon: LayoutTemplate,
          run: () => setPlace('home'),
        },
        { id: 'go-kit', label: 'Kit', group: 'Go to', icon: Shapes, run: () => setPlace('kit') },
      ],
      [],
    ),
  )

  return (
    <WindowSky className="flex h-screen overflow-hidden">
      <Sidebar place={place} onOpen={setPlace} onSearch={() => setIsSearchOpen(true)} />
      <main className="my-2 me-2 ms-1 min-w-0 flex-1 overflow-auto rounded-xl border bg-background">
        {place === 'kit' ? <KitPlaceholder /> : <HomePlaceholder />}
      </main>
      <CommandMenu />
      {isSplashOpen ? <Splash isReady={isReady} onDone={closeSplash} /> : null}
    </WindowSky>
  )
}

/** Until E2.1 brings the page. */
function HomePlaceholder() {
  const [info, setInfo] = useState<AppInfo>()

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4">
      <h1 className="font-semibold text-2xl">Horizon</h1>
      <p className="text-muted-foreground">You describe. Horizon draws.</p>
      <Button onClick={async () => setInfo(await commands.appInfo())}>Show version</Button>
      <p role="status">{info ? `Version ${info.version}` : null}</p>
    </div>
  )
}

/** Until E3.1 brings the page. */
function KitPlaceholder() {
  return (
    <div className="flex min-h-full items-center justify-center">
      <h1 className="font-semibold text-2xl">Kit</h1>
    </div>
  )
}
