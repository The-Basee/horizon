import {
  type ChangeEvent,
  type CompositionEvent,
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { fitText, lengthOf } from '../fit-text'

/** After the last key, in milliseconds. */
const PAUSE = 300
/** How much of its limit a text has when its count appears. */
const NEAR = 0.8

type TextElement = HTMLInputElement | HTMLTextAreaElement

type Draft = {
  text: string
  /** The values this field knows about: another one comes from somebody else. */
  seen: string[]
  /** On its way to Rust. It stays on the screen until the saved value arrives. */
  isSent: boolean
}

interface FieldOptions {
  /** What is saved now. */
  value: string
  /** Answers whether it was saved. */
  save: (text: string) => Promise<boolean>
  /** In visible characters. */
  limit: number
  /** An empty text keeps the old value. */
  isRequired?: boolean
  /** Also saves while the person types: the app can close before they leave the field. */
  isLive?: boolean
  /** Enter saved it, or Escape brought the old value back. */
  onDone?: () => void
}

/** Whether the saved value replaces what was sent: ours arrived, or somebody wrote after us. */
const isOver = ({ text, seen, isSent }: Draft, value: string) =>
  isSent && (value === text || !seen.includes(value))

/**
 * A text that is saved when the person leaves it or presses Enter, and comes back with Escape. What they typed is
 * never replaced by a change made elsewhere.
 */
export function useField({ value, save, limit, isRequired = false, isLive, onDone }: FieldOptions) {
  const [draft, setDraft] = useState<Draft | null>(null)
  // at once, where the state waits for the next drawing: Enter, then the blur that it causes, save one time
  const latest = useRef<Draft | null>(null)
  const put = (next: Draft | null) => {
    latest.current = next
    setDraft(next)
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new value ends a draft
  useEffect(() => {
    // forgotten for good: an undo can bring back a value that this draft knows
    if (latest.current && isOver(latest.current, value)) put(null)
  }, [value])

  /** Answers `false` when the text was refused, and is still there. */
  const commit = async () => {
    const { current } = latest
    if (!current || current.isSent) return true
    const text = current.text.trim()
    if (text === value || (isRequired && text === '')) {
      put(null)
      return true
    }
    put({ text, seen: [...current.seen, value, text], isSent: true })
    const isSaved = await save(text)
    if (!isSaved && latest.current?.isSent) put({ ...latest.current, isSent: false })
    return isSaved
  }

  // the field can leave without a blur, when the selection changes by itself
  const lastCommit = useRef(commit)
  useLayoutEffect(() => {
    lastCommit.current = commit
  })
  useLayoutEffect(() => () => void lastCommit.current(), [])

  const savePause = async () => {
    const { current } = latest
    const text = current?.text.trim() ?? ''
    if (!current || current.isSent || text === value || (isRequired && text === '')) return
    // what is typed stays as it is, with its last space
    put({ ...current, seen: [...current.seen, text] })
    await save(text)
  }
  const lastPause = useRef(savePause)
  useLayoutEffect(() => {
    lastPause.current = savePause
  })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const write = (text: string) => {
    put({ text, seen: latest.current?.seen ?? [value], isSent: false })
    clearTimeout(timer.current)
    if (isLive) timer.current = setTimeout(() => void lastPause.current(), PAUSE)
  }
  /** What was there before the person typed, also when a part of it was saved. */
  const cancel = () => {
    const [first, ...ours] = latest.current?.seen ?? []
    put(null)
    clearTimeout(timer.current)
    if (first !== undefined && first !== value && ours.includes(value)) void save(first)
  }
  const writeFitted = (element: TextElement) => {
    const { text, caret } = fitText(
      element.value,
      element.selectionStart ?? element.value.length,
      limit,
    )
    if (text !== element.value) {
      // here and not at the next drawing, which would send the caret to the end
      element.value = text
      element.setSelectionRange(caret, caret)
    }
    write(text)
  }

  const shown = draft && !isOver(draft, value) ? draft : null
  const text = shown?.text ?? value
  const length = lengthOf(text)
  return {
    commit,
    /** As if it was typed. */
    write,
    /** Forgets what was typed. */
    reset: () => put(null),
    /** What somebody else wrote while the person was typing. */
    changedTo: shown && !shown.isSent && !shown.seen.includes(value) ? value : null,
    /** `70/80`, near the limit only. */
    count: length >= limit * NEAR ? `${length}/${limit}` : null,
    input: {
      value: text,
      onChange: ({ currentTarget, nativeEvent }: ChangeEvent<TextElement>) => {
        // a word that is not finished is never changed under the input method
        if (nativeEvent instanceof InputEvent && nativeEvent.isComposing) write(currentTarget.value)
        else writeFitted(currentTarget)
      },
      onCompositionEnd: ({ currentTarget }: CompositionEvent<TextElement>) =>
        writeFitted(currentTarget),
      onKeyDown: async (event: KeyboardEvent<TextElement>) => {
        // Enter also ends a word written with an input method, which WebKit only tells with 229
        if (event.nativeEvent.isComposing || event.keyCode === 229) return
        if (event.key !== 'Enter' && event.key !== 'Escape') return
        event.preventDefault()
        if (event.key === 'Escape') cancel()
        else if (!(await commit())) return
        onDone?.()
      },
    },
  }
}
