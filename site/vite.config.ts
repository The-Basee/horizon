import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

/** Writes a drawing in the page, in place of `<!-- name.svg -->`: its text has our font, and its parts can move. */
const drawings: Plugin = {
  name: 'drawings',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html.replace(/<!-- (\w+\.svg) -->/g, (_, file) =>
        readFileSync(`${import.meta.dirname}/assets/${file}`, 'utf8'),
      ),
  },
}

/** The website: static files in dist-site/, beside the app and never inside it. */
export default defineConfig({
  root: import.meta.dirname,
  // relative, so it works under any domain or folder
  base: './',
  plugins: [tailwindcss(), drawings],
  build: { outDir: '../dist-site', emptyOutDir: true },
})
