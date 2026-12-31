import { create } from 'zustand'
import { commands, type Document, errorMessage, events, isAppError } from '@/ipc'
import { beforeQuit } from '@/stores/quit-store'

/** After the last key, in milliseconds. */
const SAVE_AFTER = 500

type DocumentState = {
  status: 'loading' | 'ready' | 'error'
  /** Why it cannot be shown. */
  message: string | null
  /** What the person sees, saved or not. `null` when the project has no document. */
  text: string | null
  /** The text that something else saved while this one was not saved. Nothing is saved until the person chooses. */
  other: Document | null
  /** Why the last action did not work. */
  failure: string | null
  /** Reads it again after an error. */
  retry: () => Promise<void>
  create: () => Promise<void>
  edit: (text: string) => void
  save: () => Promise<void>
  keepMine: () => Promise<void>
  takeOther: () => Promise<void>
}

const nothing = async () => {}
const closed: DocumentState = {
  status: 'loading',
  message: null,
  text: null,
  other: null,
  failure: null,
  retry: nothing,
  create: nothing,
  edit: () => {},
  save: nothing,
  keepMine: nothing,
  takeOther: nothing,
}

/** The document of the open project. */
export const useDocumentStore = create<DocumentState>()(() => closed)

/** One call at a time, also between two openings: a document is read after the last save of the one before. */
let queue: Promise<unknown> = Promise.resolve()

type Draft = { text: string; saved: Document | null; forgetQuit: () => void }

/** The texts that were not saved when their project was left. They are there when it is opened again, or saved on quit. */
const drafts = new Map<string, Draft>()

/** Shows the document of a project, saves what is typed and follows what others save. Returns what stops it. */
export function openDocument(projectId: string): () => void {
  let isClosed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  /** The last text that Rust has, as far as we know. */
  let saved: Document | null = null
  let text: string | null = null
  let other: Document | null = null

  const show = (change: Partial<DocumentState>) => {
    if (!isClosed) useDocumentStore.setState(change)
  }
  const inTurn = (work: () => Promise<void> | void) => {
    const done = queue.then(work).catch((error) => show({ failure: errorMessage(error) }))
    queue = done
    return done
  }
  const isUnsaved = () => text !== null && text !== saved?.markdown

  let isTyping = false
  /** Agents wait while something is not saved. */
  const tell = () => {
    if (isTyping === isUnsaved()) return
    isTyping = !isTyping
    // without an answer, an agent changes the text and the person chooses
    commands.documentTyping(projectId, isTyping).catch(() => {})
  }

  /** Takes what Rust has. A text that is not saved yet stays, and the person chooses. */
  const receive = (found: Document | null) => {
    if (found?.hash === saved?.hash) {
      // what changed outside is back as it was
      other = null
    } else if (found && isUnsaved() && text !== found.markdown) {
      other = found
    } else {
      if (!isUnsaved()) text = found?.markdown ?? null
      saved = found
      other = null
    }
    show({ status: 'ready', message: null, text, other })
    tell()
  }

  const send = async () => {
    clearTimeout(timer)
    if (!isUnsaved()) return show({ failure: null })
    if (text === null || other) return
    const sent = text
    try {
      const { hash } = await commands.saveDocument(projectId, sent, saved?.hash ?? null)
      saved = { markdown: sent, hash }
      show({ failure: null })
      tell()
    } catch (error) {
      if (!isAppError(error) || error.code !== 'DOCUMENT_CHANGED') throw error
      receive(await commands.getDocument(projectId))
    }
  }
  const save = () => inTurn(send)
  const keepMine = () =>
    inTurn(() => {
      // Rust keeps the text that this one replaces with the old versions
      if (other) saved = other
      other = null
      show({ other })
      return send()
    })

  const start = async () => {
    if (isClosed) return
    try {
      const found = await commands.getDocument(projectId)
      const draft = drafts.get(projectId)
      draft?.forgetQuit()
      drafts.delete(projectId)
      saved = draft ? draft.saved : found
      text = draft ? draft.text : (found?.markdown ?? null)
      receive(found)
    } catch (error) {
      show({ status: 'error', message: errorMessage(error) })
    }
    await send()
  }

  useDocumentStore.setState({
    ...closed,
    retry: () => inTurn(start),
    create: () =>
      inTurn(async () => {
        receive(await commands.createDocument(projectId))
        show({ failure: null })
      }),
    edit: (next) => {
      text = next
      show({ text })
      tell()
      clearTimeout(timer)
      timer = setTimeout(save, SAVE_AFTER)
    },
    save,
    keepMine,
    takeOther: () =>
      inTurn(() => {
        if (!other) return
        saved = other
        text = other.markdown
        other = null
        show({ text, other, failure: null })
        tell()
      }),
  })

  // listening comes first: a change between the first read and the listener would be lost
  const listening = events.documentChanged.listen(({ payload }) => {
    if (isClosed || payload.project_id !== projectId) return
    void inTurn(async () => {
      // our own save, or one that was already read
      if (payload.hash === saved?.hash && !other) return
      receive(await commands.getDocument(projectId))
      await send()
    })
  })
  listening.then(
    () => inTurn(start),
    (error) => show({ status: 'error', message: errorMessage(error) }),
  )
  // without an answer about the other text, nothing that was typed is lost
  const forgetQuit = beforeQuit(async () => {
    await keepMine()
    // another text was saved just before this one
    if (other) await keepMine()
    return !isUnsaved()
  })

  return () => {
    clearTimeout(timer)
    void save().then(() => {
      if (text !== null && isUnsaved()) drafts.set(projectId, { text, saved, forgetQuit })
      else forgetQuit()
    })
    isClosed = true
    useDocumentStore.setState(closed)
    listening.then(
      (stop) => stop(),
      () => {},
    )
  }
}
