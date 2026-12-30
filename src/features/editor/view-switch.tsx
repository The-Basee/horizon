import { Columns2, FileText, type LucideIcon, Workflow } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { ViewSwitch as Switch, VIEWS } from '@/components/view-switch'
import type { View } from '@/ipc'
import { isMac } from '@/lib/platform'
import { type Command, useCommands } from '@/stores/command-store'

const ICONS: Record<View, LucideIcon> = { document: FileText, both: Columns2, canvas: Workflow }

interface ViewSwitchProps {
  selected: View
  /** Keep it stable between renders. */
  onSelect: (view: View) => void
}

/** Chooses the view in the title bar, with its keys and from "Search or run". */
export function ViewSwitch({ selected, onSelect }: ViewSwitchProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { target, code, metaKey, ctrlKey, altKey, shiftKey } = event
      const isShortcut = isMac ? metaKey && !ctrlKey : ctrlKey && !metaKey
      if (event.defaultPrevented || !isShortcut || altKey || shiftKey) return
      // also while typing in the document, but not behind a window that is open
      if (target instanceof Element && target.closest('[role=dialog]')) return
      // the key and not its character, which changes from one keyboard to another
      const view = VIEWS.find((_, index) => code === `Digit${index + 1}`)
      if (!view) return
      event.preventDefault()
      onSelect(view.value)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onSelect])

  useCommands(
    useMemo<Command[]>(
      () =>
        VIEWS.map(({ value, label }) => ({
          id: `view-${value}`,
          label: `View: ${label}`,
          group: 'Actions',
          icon: ICONS[value],
          run: () => onSelect(value),
        })),
      [onSelect],
    ),
  )

  return <Switch selected={selected} onSelect={onSelect} />
}
