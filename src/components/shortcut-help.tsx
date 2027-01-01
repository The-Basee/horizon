import { Keyboard } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { ALL, asksFor, keysOf, type ShortcutId } from '@/lib/shortcuts'
import { type Command, useCommands } from '@/stores/command-store'

const GROUPS = ['Edit', 'Selection', 'Tools', 'View', 'App'] as const
const IDS = Object.keys(ALL) as ShortcutId[]

/** Every shortcut, with "?" or from "Search or run". */
export function ShortcutHelp() {
  const [isOpen, setIsOpen] = useState(false)
  const [commands] = useState<Command[]>(() => [
    {
      id: 'shortcuts',
      label: ALL.help.label,
      group: 'Actions',
      icon: Keyboard,
      shortcut: 'help',
      run: () => setIsOpen(true),
    },
  ])
  useCommands(commands)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!asksFor(event, 'help')) return
      event.preventDefault()
      setIsOpen(true)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="max-h-[calc(100%-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription className="sr-only">What each key does.</DialogDescription>
        <div className="columns-1 gap-8 sm:columns-2">
          {GROUPS.map((group) => (
            <section key={group} className="mb-4 break-inside-avoid">
              <h3 className="mb-1 font-medium text-muted-foreground text-xs">{group}</h3>
              <dl>
                {IDS.filter((id) => ALL[id].group === group).map((id) => (
                  <div key={id} className="flex min-h-7 items-center justify-between gap-4">
                    <dt>{ALL[id].label}</dt>
                    <dd>
                      <Kbd>{keysOf(id)}</Kbd>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
