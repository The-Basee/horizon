import { create } from 'zustand'
import { commands, events } from '@/ipc'

/** Answers whether everything is saved. */
type Task = () => Promise<boolean>

/** What must be done before the app stops. */
const tasks = new Set<Task>()

/** Whether the person is asked to quit without what could not be saved. */
export const useQuitStore = create<{ isAsking: boolean }>()(() => ({ isAsking: false }))

/** Runs `task` when the person quits. Returns what takes it away. */
export function beforeQuit(task: Task): () => void {
  tasks.add(task)
  return () => tasks.delete(task)
}

/** Answers Rust when the person quits. Rust waits two seconds, then stops without an answer. */
export function followQuit(): () => void {
  const listening = events.quitting.listen(async () => {
    const isSaved = await Promise.all([...tasks].map((task) => task().catch(() => false)))
    if (isSaved.every(Boolean)) return commands.quit()
    await commands.keepOpen()
    useQuitStore.setState({ isAsking: true })
  })
  return () => {
    listening.then(
      (stop) => stop(),
      () => {},
    )
  }
}
