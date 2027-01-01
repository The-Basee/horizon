import type { LucideIcon } from 'lucide-react'
import { useEffect } from 'react'
import { create } from 'zustand'
import type { ShortcutId } from '@/lib/shortcuts'

/** One line of "Search or run". */
export type Command = {
  id: string
  label: string
  group: 'Go to' | 'Actions'
  icon: LucideIcon
  /** Its keys are shown beside it. */
  shortcut?: ShortcutId
  run: () => void
}

type CommandState = {
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
  commands: Command[]
  /** Adds the commands and returns what takes them away. */
  register: (commands: Command[]) => () => void
}

export const useCommandStore = create<CommandState>()((set) => ({
  isOpen: false,
  setIsOpen: (isOpen) => set({ isOpen }),
  commands: [],
  register: (added) => {
    set(({ commands }) => ({ commands: [...commands, ...added] }))
    return () =>
      set(({ commands }) => ({ commands: commands.filter((command) => !added.includes(command)) }))
  },
}))

/** Offers the commands in "Search or run" while the caller is on screen. Keep the list stable between renders. */
export function useCommands(commands: Command[]) {
  const register = useCommandStore((state) => state.register)
  useEffect(() => register(commands), [register, commands])
}
