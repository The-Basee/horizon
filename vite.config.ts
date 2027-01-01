import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  // keeps the messages of the Rust compiler on screen
  clearScreen: false,
  server: {
    // Tauri opens this exact address: on another port the window would stay empty
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/target/**', '**/crates/**', '**/src-tauri/**'] },
  },
  test: {
    environment: 'jsdom',
    include: ['{src,site,benchmarks}/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // one jsdom for each worker and not for each file: half the time
    pool: 'vmThreads',
  },
})
