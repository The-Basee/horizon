import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { type AppInfo, commands } from '@/ipc'

export function App() {
  const [info, setInfo] = useState<AppInfo>()

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="font-semibold text-2xl">Horizon</h1>
      <p className="text-muted-foreground">You describe. Horizon draws.</p>
      <Button onClick={async () => setInfo(await commands.appInfo())}>Show version</Button>
      <p role="status">{info ? `Version ${info.version}` : null}</p>
    </main>
  )
}
