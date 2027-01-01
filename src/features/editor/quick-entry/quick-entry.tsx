import {
  type KeyboardEvent,
  type Ref,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Kbd } from '@/components/ui/kbd'
import type { ItemId } from '@/ipc'
import { asksFor, keysOf, withKeys } from '@/lib/shortcuts'
import type { Apply } from '../panel/hooks/use-save'
import { useQuickEntry } from './hooks/use-quick-entry'
import { Preview } from './preview'

/** More pasted lines than this scroll. */
const MOST_ROWS = 6

export type QuickEntryHandle = {
  /** Writes a text that was pasted on the canvas, after what is there. Enter sends it. */
  propose: (text: string) => void
}

interface QuickEntryProps {
  ref?: Ref<QuickEntryHandle>
  projectId: string
  apply: Apply
  onAdded: (ids: ItemId[]) => void
  /** Escape gives the focus back to the canvas. */
  onLeave: () => void
}

/** Writes connections as text, `api > postgres: SQL`. Always there, in the bar of the tools. */
export function QuickEntry({ ref, projectId, apply, onAdded, onLeave }: QuickEntryProps) {
  const entry = useQuickEntry({ projectId, apply, onAdded })
  const { text, change, plan, problem, isSending, send } = entry
  const field = useRef<HTMLTextAreaElement>(null)
  const box = useRef<HTMLFieldSetElement>(null)
  /** Enter was pressed on a text that cannot be sent: only then the problem is said. */
  const [isAsked, setIsAsked] = useState(false)
  const previewId = useId()

  useImperativeHandle(ref, () => ({
    propose: (pasted) => {
      if (isSending) return
      change(text.trim() ? `${text}\n${pasted}` : pasted)
      setIsAsked(false)
      field.current?.focus()
    },
  }))

  useLayoutEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!asksFor(event, 'quickEntry')) return
      // or the letter is typed in the field
      event.preventDefault()
      field.current?.focus()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleEnter = async (event: KeyboardEvent) => {
    // Enter also ends a word written with an input method, which WebKit only tells with 229
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.shiftKey) return
    event.preventDefault()
    if (event.repeat) return
    setIsAsked(true)
    if (await send()) setIsAsked(false)
    else box.current?.querySelector<HTMLElement>('[aria-pressed=false]')?.focus()
  }

  return (
    <fieldset
      ref={box}
      aria-label="Quick entry"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        change('')
        setIsAsked(false)
        onLeave()
      }}
      className="flex w-50 items-start gap-2 ps-3 pe-1 @min-[860px]:border-s"
    >
      <textarea
        ref={field}
        aria-label="Write a connection"
        aria-describedby={text.trim() ? previewId : undefined}
        aria-invalid={isAsked && problem !== null}
        title={`${withKeys('Write a connection', 'quickEntry')}: api > postgres: SQL\n> request, ~> async, <> two-way, - relation`}
        placeholder="api > postgres: SQL"
        rows={Math.min(MOST_ROWS, text.split('\n').length)}
        wrap="off"
        spellCheck={false}
        autoComplete="off"
        value={text}
        readOnly={isSending}
        onChange={({ target }) => {
          change(target.value)
          setIsAsked(false)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') void handleEnter(event)
        }}
        className="[scrollbar-width:none] my-1.5 min-w-0 flex-1 resize-none bg-transparent font-mono text-xs leading-5 caret-dawn outline-hidden placeholder:text-muted-foreground"
      />
      {text ? null : (
        <Kbd aria-hidden className="mt-1.75">
          {keysOf('quickEntry')}
        </Kbd>
      )}
      {text.trim() ? (
        <Preview
          id={previewId}
          plan={plan}
          problem={problem}
          isProblemSaid={isAsked}
          failure={entry.failure}
          hasManyLines={text.includes('\n')}
          onChoose={(key, id) => {
            entry.choose(key, id)
            field.current?.focus()
          }}
        />
      ) : null}
    </fieldset>
  )
}
