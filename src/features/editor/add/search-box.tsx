import { Command as CommandPrimitive } from 'cmdk'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { Command } from '@/components/ui/command'
import { Kbd } from '@/components/ui/kbd'
import { openImport } from '@/features/kit'
import { errorMessage, type KitHit } from '@/ipc'
import { useKitSearch } from '@/lib/use-kit-search'
import { GENERIC, lineOf } from './lines'
import { readText } from './operations'
import { ResultList } from './result-list'

const MOST_RESULTS = 8
const NO_HITS: KitHit[] = []
/** A click, or Enter without another key. */
const PLAIN = { isConnected: false, isKeptOpen: false }

export type Choice = {
  /** What was typed, with its subtitle. */
  text: string
  /** `null`: a generic component, or no icon. */
  hit: KitHit | null
  isConnected: boolean
}

interface SearchBoxProps {
  /** `add` names a component, with or without an icon. `choose` picks an icon, or none. */
  mode: 'add' | 'choose'
  label: string
  placeholder: string
  projectId: string
  /** Whether what is added is connected to something. */
  connects?: 'never' | 'with-shift' | 'always'
  /** What it throws is shown in the box, which stays open. */
  onChoose: (choice: Choice) => Promise<void>
  onClose: () => void
}

/** Type a name, choose, press Enter. */
export function SearchBox({
  mode,
  label,
  placeholder,
  projectId,
  connects = 'never',
  onChoose,
  onClose,
}: SearchBoxProps) {
  const [text, setText] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const isAdd = mode === 'add'
  const name = isAdd ? readText(text).name : text.trim()
  const { results, search } = useKitSearch(name, projectId, MOST_RESULTS)
  const hits = results?.hits ?? NO_HITS

  const how = useRef(PLAIN)
  // at once, where `isSending` waits for the next drawing: a double click adds one component
  const isBusy = useRef(false)
  const isOpen = useRef(true)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])

  const [shownText, setShownText] = useState<string>()
  const [chosen, setChosen] = useState('')
  if (results && results.text !== shownText) {
    setShownText(results.text)
    // "No icon" is above the last icons used, and is only there while nothing is typed
    const first = !isAdd && results.text === '' ? GENERIC : (hits[0]?.key ?? GENERIC)
    setChosen(lineOf(first, results.text))
  }

  const choose = async (hit: KitHit | null) => {
    const { isConnected, isKeptOpen } = how.current
    how.current = PLAIN
    // a generic component needs a name, and "No icon" is not an answer to a name that was not found
    if (isBusy.current || (!hit && isAdd === (name === ''))) return
    isBusy.current = true
    setIsSending(true)
    setFailure(null)
    try {
      await onChoose({ text, hit, isConnected: isConnected || connects === 'always' })
      if (isAdd && isKeptOpen) setText('')
      else onClose()
    } catch (error) {
      setFailure(errorMessage(error))
    } finally {
      isBusy.current = false
      setIsSending(false)
    }
  }

  const handleKeyDown = async (event: KeyboardEvent) => {
    // Enter also ends a word written with an input method, which WebKit only tells with 229
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (isBusy.current || event.repeat) return event.preventDefault()
    how.current = { isConnected: event.shiftKey, isKeptOpen: event.metaKey || event.ctrlKey }
    // cmdk then chooses the line
    if (results?.text === name) return
    // the results on the screen are for an older text
    event.preventDefault()
    // no icon is removed before the line that does it is seen
    if (!isAdd && name === '') return
    isBusy.current = true
    setIsSending(true)
    const found = await search()
    isBusy.current = false
    setIsSending(false)
    // without the icons, a generic component is not what was asked: the person decides
    if (isOpen.current && !found.failure) await choose(found.hits[0] ?? null)
  }

  const isNothingFound = results !== null && results.text !== '' && hits.length === 0
  const problem = failure ?? results?.failure
  // cmdk tells a screen reader the line that the arrows choose, but not the first one, which it chooses alone
  const count = hits.length === 1 ? '1 icon' : `${hits.length} icons`
  const news = isNothingFound
    ? `No icon has this name.${isAdd ? ` Enter adds "${name}" as a generic component.` : ''}`
    : !isAdd && results?.text === ''
      ? 'Enter chooses No icon.'
      : hits[0]
        ? `${count}. Enter ${isAdd ? 'adds' : 'chooses'} ${hits[0].name}.`
        : null

  return (
    <Command
      label={label}
      shouldFilter={false}
      vimBindings={false}
      value={chosen}
      onValueChange={setChosen}
      onKeyDown={handleKeyDown}
      className="gap-1.5 bg-transparent p-2"
    >
      {/* cmdk chooses the first line each time its value changes: a subtitle must not lose the choice */}
      <CommandPrimitive.Input value={name} asChild>
        <input
          value={text}
          onChange={({ target }) => {
            setText(target.value)
            setFailure(null)
            // Enter on an empty list chose nothing
            how.current = PLAIN
          }}
          readOnly={isSending}
          placeholder={placeholder}
          className="w-full bg-transparent px-2.5 py-2 font-semibold text-base caret-dawn outline-hidden placeholder:font-normal placeholder:text-muted-foreground placeholder:text-sm"
        />
      </CommandPrimitive.Input>
      {isNothingFound && !problem ? (
        <p aria-hidden className="px-2.5 text-muted-foreground text-xs">
          No icon has this name.
        </p>
      ) : null}
      <ResultList
        mode={mode}
        name={name}
        searched={results?.text ?? ''}
        hits={hits}
        isNothingFound={isNothingFound}
        onChoose={choose}
        onImport={() => {
          onClose()
          openImport(projectId)
        }}
      />
      {problem ? (
        <p role="alert" className="px-2.5 py-1 text-destructive">
          {problem}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {problem ? null : news}
      </p>
      {/* not the C, G and T of the design: here a letter is typed, and what they start does not exist yet */}
      <p className="flex items-center gap-1.5 px-2.5 py-1.5 font-medium text-muted-foreground text-xs">
        <Kbd>↵</Kbd> {connects === 'always' ? 'Add and connect' : isAdd ? 'Add' : 'Choose'}
        {connects === 'with-shift' ? (
          <>
            <Kbd>⇧↵</Kbd> Add and connect
          </>
        ) : null}
        {connects === 'always' ? (
          <>
            <Kbd>Esc</Kbd> Keep the arrow alone
          </>
        ) : null}
      </p>
    </Command>
  )
}
