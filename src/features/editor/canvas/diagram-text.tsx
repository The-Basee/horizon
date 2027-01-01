import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Component, Diagram, ItemId } from '@/ipc'

interface DiagramTextProps {
  diagram: Diagram
  selection: ItemId[]
  onSelect: (selection: ItemId[]) => void
  /** Gives the focus back to the canvas. */
  onClose: () => void
}

/** What a component is and what it talks to: "REST API, Go. Connects to PostgreSQL, SQL." */
export function describe(diagram: Diagram, { id, name, subtitle }: Component): string {
  const nameOf = (id: ItemId) => diagram.components?.find((item) => item.id === id)?.name
  const links = (diagram.connections ?? [])
    .filter(({ from }) => from === id)
    .map(({ to, label }) => [nameOf(to), label].filter(Boolean).join(', '))
  const first = `${[name, subtitle].filter(Boolean).join(', ')}.`
  return links.length > 0 ? `${first} Connects to ${links.join('; ')}.` : first
}

/** The diagram in words. Hidden until the keyboard comes to it, and made when it opens. */
export function DiagramText({ diagram, selection, onSelect, onClose }: DiagramTextProps) {
  const [isOpen, setIsOpen] = useState(false)

  const line = (id: ItemId, text: string) => (
    <button
      type="button"
      aria-current={selection.includes(id)}
      className="w-full rounded-sm px-2 py-1 text-start aria-current:bg-accent"
      onFocus={() => onSelect([id])}
    >
      {text}
    </button>
  )

  if (!isOpen) {
    return (
      <Button
        variant="secondary"
        className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:z-20 focus:px-3"
        onClick={() => setIsOpen(true)}
      >
        Read the diagram as text
      </Button>
    )
  }
  const close = () => {
    setIsOpen(false)
    onClose()
  }
  return (
    <section
      aria-label="The diagram as text"
      className="absolute start-3 top-3 z-20 max-h-[calc(100%-1.5rem)] w-96 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border bg-popover p-3 shadow-lg"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        close()
      }}
    >
      <Button autoFocus variant="secondary" onClick={close}>
        Close the text
      </Button>
      <ul className="ps-3">
        {diagram.components?.map((component) => (
          <li key={component.id}>{line(component.id, describe(diagram, component))}</li>
        ))}
      </ul>
    </section>
  )
}
