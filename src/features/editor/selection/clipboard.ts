import type { Copied } from '@/ipc'
import { textOf } from './copied'
import { useCopiedStore } from './copied-store'

/** The name of our own format, next to the plain text. */
const TYPE = 'application/x-horizon+json'

/** Puts the copy in the clipboard. It rejects when the clipboard cannot be written. */
export async function writeCopied(copied: Copied): Promise<void> {
  const [text, json] = [textOf(copied), JSON.stringify(copied)]
  useCopiedStore.setState({ copied: { text, json } })
  let isWritten = false
  const write = (event: ClipboardEvent) => {
    event.preventDefault()
    event.stopImmediatePropagation()
    event.clipboardData?.setData('text/plain', text)
    event.clipboardData?.setData(TYPE, json)
    isWritten = true
  }
  // without a selected text, WebKit only copies when a page refuses this event
  const allow = (event: Event) => event.preventDefault()
  document.addEventListener('beforecopy', allow)
  document.addEventListener('copy', write, { capture: true })
  // the only way to write a type of our own that every window of Tauri has
  document.execCommand?.('copy')
  document.removeEventListener('beforecopy', allow)
  document.removeEventListener('copy', write, { capture: true })
  if (!isWritten) await navigator.clipboard.writeText(text)
}

/** What Horizon copied, when it is still what the clipboard has. Rust checks it. */
export function readClipboard(data: DataTransfer | null): string | null {
  const own = data?.getData(TYPE)
  if (own) return own
  // Windows ends the lines of a text in its own way
  const text = data?.getData('text/plain').replaceAll('\r\n', '\n')
  const { copied } = useCopiedStore.getState()
  return copied && text === copied.text ? copied.json : null
}
