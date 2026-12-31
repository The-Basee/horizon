import { create } from 'zustand'
import { events, type ItemId } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { textOf, type Work, withBatch } from '../changes'

/** One batch, outlined for a moment. */
export type Outlined = { revision: number; by: string; ids: ItemId[] }

type ChangesState = {
  works: Work[]
  outlined: Outlined[]
  /** The items to bring into view: the person pressed Show. */
  wanted: ItemId[] | null
  /** Nothing leaves while the window is hidden. */
  isAway: boolean
  /** What a screen reader says: each message once, whatever is added to it. */
  announced: string
}

const none = { works: [], outlined: [], wanted: null, announced: '' }

export const useChangesStore = create<ChangesState>()(() => ({ ...none, isAway: false }))

/** Follows what the agents do in a diagram. Returns what stops it. */
export function followChanges(diagramId: string): () => void {
  const { setState, getState } = useChangesStore
  const handleVisibility = () => {
    const isAway = document.hidden
    const told = getState().works.filter((work) => work.wasAway && work.isShown)
    setState(
      isAway || told.length === 0 ? { isAway } : { isAway, announced: told.map(textOf).join('. ') },
    )
  }
  const listening = events.diagramChanged.listen(({ payload }) => {
    const { actor, revision, changed_ids: ids } = payload
    if (payload.diagram_id !== diagramId) return
    const { works, outlined, announced } = getState()
    const { isAway } = getState()
    const diagram = useDiagramStore.getState().diagram ?? {}
    const next = withBatch(works, { actor, revision, ids, at: Date.now(), isAway }, diagram)
    const work = next.find((work) => work.actor === actor)
    const isNew = work !== undefined && !works.some(({ key }) => key === work.key)
    setState({
      works: next,
      outlined: work ? [...outlined, { revision, by: work.by, ids }] : outlined,
      announced: isNew && !isAway ? textOf(work) : announced,
    })
  })
  setState({ ...none, isAway: document.hidden })
  document.addEventListener('visibilitychange', handleVisibility)
  return () => {
    document.removeEventListener('visibilitychange', handleVisibility)
    setState(none)
    listening.then(
      (stop) => stop(),
      () => {},
    )
  }
}

/** The message leaves. Another batch that comes soon brings it back, with the count of both. */
export const hideWork = (key: string) =>
  useChangesStore.setState(({ works }) => ({
    works: works.map((work) => (work.key === key ? { ...work, isShown: false } : work)),
  }))

/** What was undone is not told any more. */
export const forgetWork = (key: string) =>
  useChangesStore.setState(({ works, outlined }) => {
    const by = works.find((work) => work.key === key)?.by
    return {
      works: works.filter((work) => work.key !== key),
      outlined: outlined.filter((one) => one.by !== by),
    }
  })

export const endOutline = (revision: number) =>
  useChangesStore.setState(({ outlined }) => ({
    outlined: outlined.filter((one) => one.revision !== revision),
  }))

/** Goes to what an agent changed, and outlines it again. */
export const showWork = ({ by, ids }: Work) =>
  useChangesStore.setState(({ outlined }) => ({
    wanted: ids,
    // a number that no revision has
    outlined: [...outlined.filter((one) => one.by !== by), { revision: -Date.now(), by, ids }],
  }))

export const endShow = () => useChangesStore.setState({ wanted: null })
