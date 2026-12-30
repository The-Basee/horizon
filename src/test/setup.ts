import '@testing-library/jest-dom/vitest'
import { clearMocks } from '@tauri-apps/api/mocks'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom has no layout, and cmdk measures its list and scrolls to the chosen line
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= () => {}

afterEach(async () => {
  cleanup()
  // a listener of Tauri is taken away in the next task, and still needs the mock
  await new Promise((resolve) => setTimeout(resolve))
  clearMocks()
})
