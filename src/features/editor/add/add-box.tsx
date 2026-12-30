import { Command as CommandPrimitive } from 'cmdk'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { Command } from '@/components/ui/command'
import { Kbd } from '@/components/ui/kbd'
import { errorMessage, type ItemId, type KitHit } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { useKitSearch } from './hooks/use-kit-search'
import { GENERIC, lineOf } from './lines'
import { addOperations, around, NEW, readText } from './operations'
import { ResultList } from './result-list'

const NO_HITS: KitHit[] = []
/** A click, or Enter without another key. */
const PLAIN = { isConnected: false, isKeptOpen: false }

interface AddBoxProps {
  projectId: string
  selection: ItemId[]
  onAdded: (id: ItemId) => void
  onClose: () => void
}

/** Type a name, choose, press Enter. */
export function AddBox({ projectId, selection, onAdded, onClose }: AddBoxProps) {
  const { diagram, apply } = useDiagramStore()
  const [text, setText] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const { name } = readText(text)
  const { results, search } = useKitSearch(name, projectId)
  const hits = results?.hits ?? NO_HITS
  const { group, from } = around(diagram ?? {}, selection)

  const how = useRef(PLAIN)
  // at once, where `isAdding` waits for the next drawing: a double click adds one component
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
    setChosen(lineOf(hits[0]?.key ?? GENERIC, results.text))
  }

  const add = async (hit: KitHit | null) => {
    const { isConnected, isKeptOpen } = how.current
    how.current = PLAIN
    if (isBusy.current || (!hit && !name)) return
    isBusy.current = true
    setIsAdding(true)
    setFailure(null)
    try {
      const operations = addOperations({ text, hit, group, from: isConnected ? from : [] })
      const { created } = await apply(operations)
      const id = created[NEW]
      if (id) onAdded(id)
      if (isKeptOpen) setText('')
      else onClose()
    } catch (error) {
      setFailure(errorMessage(error))
    } finally {
      isBusy.current = false
      setIsAdding(false)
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
    isBusy.current = true
    setIsAdding(true)
    const found = await search()
    isBusy.current = false
    setIsAdding(false)
    // without the icons, a generic component is not what was asked: the person decides
    if (isOpen.current && !found.failure) await add(found.hits[0] ?? null)
  }

  const isNothingFound = results !== null && results.text !== '' && hits.length === 0
  const problem = failure ?? results?.failure
  // cmdk tells a screen reader the line that the arrows choose, but not the first one, which it chooses alone
  const count = hits.length === 1 ? '1 icon' : `${hits.length} icons`
  const news = isNothingFound
    ? `No icon has this name. Enter adds "${name}" as a generic component.`
    : hits[0]
      ? `${count}. Enter adds ${hits[0].name}.`
      : null

  return (
    <Command
      label="Add a component"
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
          readOnly={isAdding}
          placeholder="Type a name: PostgreSQL, Redis, API…"
          className="w-full bg-transparent px-2.5 py-2 font-semibold text-base caret-dawn outline-hidden placeholder:font-normal placeholder:text-muted-foreground placeholder:text-sm"
        />
      </CommandPrimitive.Input>
      {isNothingFound && !problem ? (
        <p aria-hidden className="px-2.5 text-muted-foreground text-xs">
          No icon has this name.
        </p>
      ) : null}
      <ResultList
        name={name}
        searched={results?.text ?? ''}
        hits={hits}
        isNothingFound={isNothingFound}
        onChoose={add}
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
        <Kbd>↵</Kbd> Add
        {from.length > 0 ? (
          <>
            <Kbd>⇧↵</Kbd> Add and connect
          </>
        ) : null}
      </p>
    </Command>
  )
}
