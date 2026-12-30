import { isMac } from '@/lib/platform'

/**
 * The place of the close, minimise and zoom buttons. macOS draws its own buttons there, at `trafficLightPosition` of
 * `tauri.conf.json`. Windows and Linux keep their native title bar, so nothing is reserved.
 */
export function WindowControls() {
  return isMac ? <div data-tauri-drag-region className="h-3 w-13 shrink-0" /> : null
}
