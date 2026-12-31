import { useCallback, useEffect, useState } from 'react'
import { type Choices, commands } from '@/ipc'

const FIRST: Choices = { format: 'png', size: 2, has_sky: true }

/** The format, the size and the background of the last picture, also after the app was closed. */
export function useChoices() {
  const [choices, setChoices] = useState(FIRST)

  useEffect(() => {
    // the first ones work too
    commands.exportChoices().then(setChoices, () => {})
  }, [])

  const choose = useCallback((next: Choices) => {
    setChoices(next)
    commands.saveExportChoices(next).catch(() => {})
  }, [])
  return { choices, choose }
}
