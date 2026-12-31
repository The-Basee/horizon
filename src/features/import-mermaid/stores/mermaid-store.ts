import { create } from 'zustand'
import { findSources } from '../lib/find-flowcharts'

/** The text that the window starts with. `null`: the window is closed. */
export const useMermaidStore = create<{ text: string | null }>(() => ({ text: null }))

export const openMermaid = (text = '') => useMermaidStore.setState({ text })
export const closeMermaid = () => useMermaidStore.setState({ text: null })

/** Whether a pasted text is a flowchart, alone or in a Markdown text. */
export const hasFlowchart = (text: string) =>
  findSources(text).some((source) =>
    /^\s*(flowchart|graph)\s+(LR|RL|TB|TD|BT)\b/m.test(source.text),
  )
