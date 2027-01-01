import { defineConfig } from 'vitest/config'

/** `pnpm e2e`: the real app, one file for each scenario, all at the same time. `pnpm readme:film`: only the film. */
export default defineConfig({
  test: {
    include: process.env.FILM ? ['e2e/film.ts'] : ['e2e/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 60_000,
    // a test that fails one time in ten is corrected, not tried again
    retry: 0,
  },
})
