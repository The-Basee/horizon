import { events, type ImportProgress } from '@/ipc'

/** Follows how far the import of a ZIP is while `work` runs. */
export async function withProgress<T>(
  onProgress: (progress: ImportProgress) => void,
  work: () => Promise<T>,
): Promise<T> {
  const stop = await events.importProgress.listen(({ payload }) => onProgress(payload))
  try {
    return await work()
  } finally {
    stop()
  }
}
