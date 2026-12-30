import { useEffect, useState } from 'react'
import { commands, type Diagram } from '@/ipc'
import type { Source } from '../lib/find-flowcharts'
import { summary } from '../lib/summary'
import { namesOf, toDiagram } from '../lib/to-diagram'

export type ReadState =
  | { kind: 'nothing' }
  | { kind: 'problem'; message: string }
  | { kind: 'ready'; diagram: Diagram; summary: string }

/** Reads a flowchart each time its text changes. The parser is loaded with the first one. */
export function useFlowchart(source: Source | undefined): ReadState {
  const [state, setState] = useState<ReadState>({ kind: 'nothing' })
  const text = source?.text ?? ''
  const linesBefore = source?.linesBefore ?? 0

  useEffect(() => {
    let isOld = false
    const read = async (): Promise<ReadState> => {
      if (!text.trim()) return { kind: 'nothing' }
      const { readFlowchart } = await import('../lib/read-flowchart')
      const reading = readFlowchart({ text, linesBefore })
      if ('problem' in reading) return { kind: 'problem', message: reading.problem }
      const { flowchart } = reading
      const names = namesOf(flowchart)
      // without the kit, the components have the generic look
      const keys = await commands.matchIcons(names).catch(() => [])
      const icons = new Map(
        names.flatMap((name, index) => {
          const key = keys[index]
          return key ? [[name, key] as const] : []
        }),
      )
      return { kind: 'ready', diagram: toDiagram(flowchart, icons), summary: summary(flowchart) }
    }
    read().then(
      (next) => {
        if (!isOld) setState(next)
      },
      () => {
        if (!isOld) setState({ kind: 'problem', message: 'This text cannot be read.' })
      },
    )
    return () => {
      isOld = true
    }
  }, [text, linesBefore])

  return state
}
