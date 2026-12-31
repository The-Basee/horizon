import { useState } from 'react'
import { type CloudPack, commands, errorMessage, type ImportProgress, type Refused } from '@/ipc'
import { reloadAssets } from '@/stores/asset-store'
import { loadKit } from '@/stores/kit-store'
import { withProgress } from '../../import/with-progress'

type Result = { text: string; refused: Refused[] }

/** Imports the pack of a cloud from the ZIP that the person chooses. */
export function useCloudImport(projectId: string | null, onAdded: () => Promise<void>) {
  const [isBusy, setIsBusy] = useState(false)
  const [progress, setProgress] = useState<ImportProgress | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  const choose = async ({ id, name }: CloudPack) => {
    setIsBusy(true)
    setResult(null)
    try {
      const report = await withProgress(setProgress, () => commands.importCloud(id))
      // the window of the system was closed, or the import was stopped
      if (!report) return
      setResult({ text: `${report.icons} icons of ${name} added`, refused: report.refused })
      await Promise.all([onAdded(), loadKit(projectId), reloadAssets(`${id}:`)])
    } catch (error) {
      setResult({ text: `Nothing was added: ${errorMessage(error)}`, refused: [] })
    } finally {
      setIsBusy(false)
      setProgress(null)
    }
  }
  return { isBusy, progress, result, choose }
}
