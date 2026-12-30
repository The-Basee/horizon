import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

/** The website: static files in dist-site/, beside the app and never inside it. */
export default defineConfig({
  root: import.meta.dirname,
  // relative, so it works under any domain or folder
  base: './',
  plugins: [tailwindcss()],
  build: { outDir: '../dist-site', emptyOutDir: true },
})
