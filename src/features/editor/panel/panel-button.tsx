import { PanelRight } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { IconButton } from '@/components/icon-button'
import { takesKeys } from '@/lib/takes-keys'
import { type Command, useCommands } from '@/stores/command-store'

interface PanelButtonProps {
  isOpen: boolean
  onToggle: () => void
  className?: string
}

/** Opens and closes the details, also with its key and from "Search or run". */
export function PanelButton({ isOpen, onToggle, className }: PanelButtonProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { target, key, metaKey, ctrlKey, altKey, repeat } = event
      if (event.defaultPrevented || repeat || metaKey || ctrlKey || altKey) return
      if (key.toLowerCase() === 'i' && !takesKeys(target)) onToggle()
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
          run: onToggle,
        },
      ],
      [onToggle],
    ),
  )

  return (
    <IconButton
      icon={PanelRight}
      label="Details (I)"
      isActive={isOpen}
      onClick={onToggle}
      className={className}
    />
  )
}
