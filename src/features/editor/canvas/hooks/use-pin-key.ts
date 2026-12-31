import { useLayoutEffect } from 'react'
import type { ItemId } from '@/ipc'
import { asksFor } from '@/lib/shortcuts'
import type { Save } from '../../panel/hooks/use-save'
import { togglePins } from '../arrange'
import type { Picture } from '../to-flow'

/** Shift+P pins what is selected where it is, or releases it. P alone is the pencil. */
export function usePinKey(picture: Picture, selection: ItemId[], save: Save) {
  useLayoutEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || !asksFor(event, 'pin')) return
      const operations = togglePins(picture, selection)
      if (operations.length === 0) return
      event.preventDefault()
      void save(operations)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [picture, selection, save])
}
