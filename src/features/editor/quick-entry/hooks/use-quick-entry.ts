import { useEffect, useMemo, useRef, useState } from 'react'
import { errorMessage, type ItemId } from '@/ipc'
import { loadIcons } from '@/stores/asset-store'
import { useDiagramStore } from '@/stores/diagram-store'
import type { Apply } from '../../panel/hooks/use-save'
import { findHits } from '../find-hits'
import { parse } from '../parse'
import { type Choices, type Hits, namesOf, planOf } from '../plan'

const WAIT_MS = 60
const NO_CHOICES: Choices = {}

interface QuickEntryOptions {
  projectId: string
  apply: Apply
  onAdded: (ids: ItemId[]) => void
}

/** Reads what is typed, and shows what it will do before it is sent as one batch. */
export function useQuickEntry({ projectId, apply, onAdded }: QuickEntryOptions) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<{ names: string; hits: Hits } | null>(null)
  const [choices, setChoices] = useState(NO_CHOICES)
  const [failure, setFailure] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const isBusy = useRef(false)
  const diagram = useDiagramStore((state) => state.diagram)

  const read = useMemo(() => parse(text), [text])
  const lines = 'lines' in read ? read.lines : null
  const names = JSON.stringify(lines ? namesOf(lines) : [])
  const isFound = found?.names === names
  const plan = useMemo(
    () => (lines?.length && diagram && found ? planOf(lines, diagram, found.hits, choices) : null),
    [lines, diagram, found, choices],
  )

  useEffect(() => {
    if (names === '[]') return
    let isOld = false
    const timer = setTimeout(async () => {
      try {
        const hits = await findHits(JSON.parse(names), projectId)
        if (!isOld) setFound({ names, hits })
      } catch (error) {
        // without the icons, generic components are not what was asked
        if (!isOld) setFailure(errorMessage(error))
      }
    }, WAIT_MS)
    return () => {
      isOld = true
      clearTimeout(timer)
    }
  }, [names, projectId])
  useEffect(() => {
    if (plan) void loadIcons({ components: plan.used })
  }, [plan])

  const change = (next: string) => {
    setText(next)
    setFailure(null)
    setChoices(NO_CHOICES)
  }

  /** Answers whether everything was saved. Nothing is, while the text has a problem or a name is not sure. */
  const send = async (): Promise<boolean> => {
    if (isBusy.current || !lines?.length) return false
    isBusy.current = true
    setIsSending(true)
    setFailure(null)
    try {
      // Enter came before the icons of the last letters
      const hits = isFound ? found.hits : await findHits(JSON.parse(names), projectId)
      setFound({ names, hits })
      const now = planOf(lines, useDiagramStore.getState().diagram ?? {}, hits, choices)
      if (now.questions.some(({ chosen }) => !chosen)) return false
      if (now.operations.length > 0) {
        const created = await apply(now.operations)
        const added = now.used.flatMap(({ id, isGroup }) => (isGroup ? [] : (created[id] ?? [])))
        if (added.length > 0) onAdded(added)
      }
      change('')
      return true
    } catch (error) {
      setFailure(errorMessage(error))
      return false
    } finally {
      isBusy.current = false
      setIsSending(false)
    }
  }

  return {
    text,
    change,
    problem: 'problem' in read ? read.problem : null,
    plan,
    choose: (key: string, id: ItemId) => setChoices((before) => ({ ...before, [key]: id })),
    failure,
    isSending,
    send,
  }
}
