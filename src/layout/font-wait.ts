const TIMEOUT_MS = 2000

export type FontWait = {
  /** Resolves when the fonts are there, when they cannot be read, or after 2 s. Never fails. */
  ready: Promise<void>
  /**
   * Call it with each layout, before it measures. If the fonts are not there yet, `onReady` is
   * called when they are: the texts were measured with the font of the system.
   */
  onLate: (onReady: () => void) => void
  /** They are still on their way. Not when they cannot be read: then nothing better comes. */
  isLate: () => boolean
}

export function waitForFonts(loading: Promise<void>): FontWait {
  let isLoaded = false
  let hasFailed = false
  const loaded = loading.then(
    () => {
      isLoaded = true
    },
    () => {
      hasFailed = true
    },
  )
  return {
    ready: Promise.race([loaded, new Promise<void>((resolve) => setTimeout(resolve, TIMEOUT_MS))]),
    onLate: (onReady) => {
      if (!isLoaded) loaded.then(() => isLoaded && onReady())
    },
    isLate: () => !isLoaded && !hasFailed,
  }
}
