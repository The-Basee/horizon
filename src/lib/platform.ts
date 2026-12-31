/** Only macOS draws the buttons of the window, and has Cmd as the shortcut key. */
export const isMac = navigator.userAgent.includes('Mac')

/** `⌘K` on macOS, `Ctrl K` elsewhere. */
export const shortcut = (key: string) => (isMac ? `⌘${key}` : `Ctrl ${key}`)
