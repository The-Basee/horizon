import { defaultFilter } from 'cmdk'
import { useEffect } from 'react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { isShortcut, keysOf } from '@/lib/shortcuts'
import { useCommandStore } from '@/stores/command-store'

/** Searches the names only: the value of a line is its id, which the person never sees. */
const filterByName = (_id: string, search: string, names: string[] = []) =>
  defaultFilter(names.join(' '), search)

const GROUPS = ['Go to', 'Actions'] as const

/** "Search or run": Cmd+K on macOS, Ctrl+K elsewhere. It shows what the pages registered with `useCommands`. */
export function CommandMenu() {
  const { isOpen, setIsOpen, commands } = useCommandStore()

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isShortcut(event, 'commands')) return
      event.preventDefault()
      setIsOpen(!useCommandStore.getState().isOpen)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [setIsOpen])

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent
        showCloseButton={false}
        className="top-1/4 translate-y-0 p-0 shadow-2xl sm:max-w-lg"
      >
        <DialogTitle className="sr-only">Search or run</DialogTitle>
        <DialogDescription className="sr-only">
          Type to find a page or an action, then press Enter.
        </DialogDescription>
        <Command filter={filterByName}>
          <CommandInput placeholder="Search or run" />
          <CommandList>
            <CommandEmpty className="text-muted-foreground">Nothing has this name.</CommandEmpty>
            {GROUPS.map((group) => {
              const items = commands.filter((command) => command.group === group)
              if (items.length === 0) return null
              return (
                <CommandGroup key={group} heading={group}>
                  {items.map(({ id, label, icon: Icon, shortcut, run }) => (
                    <CommandItem
                      key={id}
                      value={id}
                      keywords={[label]}
                      onSelect={() => {
                        setIsOpen(false)
                        run()
                      }}
                      className="gap-3 px-2.5 py-2 font-medium data-selected:bg-accent"
                    >
                      <Icon className="text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      {shortcut ? <Kbd aria-hidden>{keysOf(shortcut)}</Kbd> : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )
            })}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
