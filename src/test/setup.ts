import '@testing-library/jest-dom/vitest'
import { clearMocks } from '@tauri-apps/api/mocks'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// a page that is loaded when it opens can take more than the usual second on a busy computer
configure({ asyncUtilTimeout: 4000 })

// jsdom has no layout, and cmdk measures its list and scrolls to the chosen line
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// jsdom draws nothing, so everything is on screen
globalThis.IntersectionObserver ??= class {
  tell: IntersectionObserverCallback
  constructor(tell: IntersectionObserverCallback) {
    this.tell = tell
  }
  observe() {
    this.tell([{ isIntersecting: true } as IntersectionObserverEntry], this as never)
  }
  unobserve() {}
  disconnect() {}
} as never
Element.prototype.scrollIntoView ??= () => {}
// the text editor asks where its letters are
Range.prototype.getClientRects ??= () => [] as never

afterEach(async () => {
  cleanup()
  // a listener of Tauri is taken away in the next task, and still needs the mock
  await new Promise((resolve) => setTimeout(resolve))
  clearMocks()
})
