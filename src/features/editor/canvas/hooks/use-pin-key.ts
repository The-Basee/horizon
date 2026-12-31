import { useEffect } from 'react'
import type { ItemId } from '@/ipc'
import { takesKeys } from '@/lib/takes-keys'
import type { Save } from '../../panel/hooks/use-save'
import { togglePins } from '../arrange'
import type { Picture } from '../to-flow'

/** Shift+P pins what is selected where it is, or releases it. P alone is the pencil. */
export function usePinKey(picture: Picture, selection: ItemId[], save: Save) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isOther = event.ctrlKey || event.metaKey || event.altKey || event.repeat
      if (!event.shiftKey || event.key.toLowerCase() !== 'p' || isOther) return
      if (event.defaultPrevented || takesKeys(event.target)) return
      const operations = togglePins(picture, selection)
      if (operations.length === 0) return
      event.preventDefault()
      void save(operations)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [picture, selection, save])
}
