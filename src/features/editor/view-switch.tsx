import { Columns2, FileText, type LucideIcon, Workflow } from 'lucide-react'
import { useLayoutEffect, useMemo } from 'react'
import { ViewSwitch as Switch, VIEWS } from '@/components/view-switch'
import type { View } from '@/ipc'
import { isShortcut } from '@/lib/shortcuts'
import { type Command, useCommands } from '@/stores/command-store'

const ICONS: Record<View, LucideIcon> = { document: FileText, both: Columns2, canvas: Workflow }

interface ViewSwitchProps {
  selected: View
  /** Keep it stable between renders. */
  onSelect: (view: View) => void
}

/** Chooses the view in the title bar, with its keys and from "Search or run". */
export function ViewSwitch({ selected, onSelect }: ViewSwitchProps) {
  useLayoutEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { target } = event
      if (event.defaultPrevented) return
      // also while typing in the document, but not behind a window that is open
      if (target instanceof Element && target.closest('[role=dialog]')) return
      const view = VIEWS.find(({ value }) => isShortcut(event, value))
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
          shortcut: value,
          run: () => onSelect(value),
        })),
      [onSelect],
    ),
  )

  return <Switch selected={selected} onSelect={onSelect} />
}
