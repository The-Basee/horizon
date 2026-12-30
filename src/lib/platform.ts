/** The window keeps its native title bar everywhere but on macOS, and Cmd is the shortcut key only there. */
export const isMac = navigator.userAgent.includes('Mac')

/** `⌘K` on macOS, `Ctrl K` elsewhere. */
export const shortcut = (key: string) => (isMac ? `⌘${key}` : `Ctrl ${key}`)
