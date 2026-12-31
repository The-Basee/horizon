import { PanelRight } from 'lucide-react'
import { useLayoutEffect, useMemo } from 'react'
import { IconButton } from '@/components/icon-button'
import { asksFor, withKeys } from '@/lib/shortcuts'
import { type Command, useCommands } from '@/stores/command-store'

interface PanelButtonProps {
  isOpen: boolean
  onToggle: () => void
  className?: string
}

/** Opens and closes the details, also with its key and from "Search or run". */
export function PanelButton({ isOpen, onToggle, className }: PanelButtonProps) {
  useLayoutEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.repeat && asksFor(event, 'details')) onToggle()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onToggle])

  useCommands(
    useMemo<Command[]>(
      () => [
        {
          id: 'details',
          label: 'Show or hide the details',
          group: 'Actions',
          icon: PanelRight,
          shortcut: 'details',
          run: onToggle,
        },
      ],
      [onToggle],
    ),
  )

  return (
    <IconButton
      icon={PanelRight}
      label={withKeys('Details', 'details')}
      isActive={isOpen}
      onClick={onToggle}
      className={className}
    />
  )
}
