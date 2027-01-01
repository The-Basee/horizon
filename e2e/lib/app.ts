import { type ChildProcess, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, openSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { onTestFinished } from 'vitest'
import { remote } from 'webdriverio'

/** Where the two programs are: `pnpm e2e:build` puts them there. */
const PROGRAMS = resolve(process.env.HORIZON_BIN ?? 'target/debug')
/** The pictures and the logs of what failed. CI keeps them. */
const RESULTS = resolve(process.env.E2E_RESULTS ?? 'e2e/results')
const END = process.platform === 'win32' ? '.exe' : ''

export const program = (name: 'horizon' | 'horizon-mcp') => join(PROGRAMS, name + END)

export type Page = Awaited<ReturnType<typeof remote>>

/** In milliseconds: what is not there after that never comes. */
const LONGEST = 20_000

/** Asks again until the answer is there. Never waits for a time. */
export async function until<T>(what: string, ask: () => Promise<T> | T, longest = LONGEST) {
  const end = Date.now() + longest
  let problem: unknown
  while (Date.now() < end) {
    try {
      const answer = await ask()
      if (answer) return answer
    } catch (error) {
      problem = error
    }
    await new Promise((next) => setTimeout(next, 50))
  }
  throw new Error(`Not in ${longest} ms: ${what}`, { cause: problem })
}

const freePort = () =>
  new Promise<number>((done, fail) => {
    const server = createServer().once('error', fail)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() => (address && typeof address === 'object' ? done(address.port) : fail()))
    })
  })

/** One computer with nothing on it: its data, its downloads, and the port that drives its window. */
export async function newPlace(name: string, extra: Record<string, string> = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'horizon-e2e-'))
  const downloads = join(folder, 'downloads')
  mkdirSync(downloads)
  mkdirSync(RESULTS, { recursive: true })
  const port = await freePort()
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HORIZON_DATA_DIR: folder,
    TAURI_WEBDRIVER_PORT: String(port),
    // what the web view keeps
    XDG_DATA_HOME: join(folder, 'web'),
    XDG_CACHE_HOME: join(folder, 'web-cache'),
    WEBVIEW2_USER_DATA_FOLDER: join(folder, 'web'),
    ...extra,
  }
  const log = openSync(join(RESULTS, `${name}.log`), 'w')
  const pages: Page[] = []
  let app: ChildProcess | undefined

  onTestFinished(async ({ task }) => {
    if (task.result?.state === 'fail') {
      await pages
        .at(-1)
        ?.saveScreenshot(join(RESULTS, `${name}.png`))
        .catch(() => {})
      const isHidden = await pages
        .at(-1)
        ?.execute(() => document.visibilityState === 'hidden')
        .catch(() => false)
      if (isHidden) console.error(`${name}: the window is not on the screen, so nothing moves in it`)
    }
    await quit()
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  })

  /** Drives a window that is already there: an agent can have started the app. */
  async function drive() {
    const page = await until('the app answers', () =>
      remote({
        hostname: '127.0.0.1',
        port,
        logLevel: 'error',
        connectionRetryCount: 0,
        // longer than the 5 seconds between two looks at a linked folder
        waitforTimeout: LONGEST,
        capabilities: { 'wdio:enforceWebDriverClassic': true },
      }),
    )
    pages.push(page)
    // the splash is over what it opens
    await page.$('[data-testid=splash]').waitForExist({ reverse: true, timeout: 30_000 })
    await page.$('h1').waitForExist()
    return page
  }

  function open() {
    app = spawn(program('horizon'), [], { env, stdio: ['ignore', log, log] })
    return drive()
  }

  /** As a power cut: the app cannot save anything more. */
  async function stopByForce() {
    const stopped = app
    if (!stopped || stopped.exitCode !== null || stopped.signalCode !== null) return
    const gone = new Promise((done) => stopped.once('exit', done))
    stopped.kill('SIGKILL')
    await gone
  }

  async function quit() {
    await stopByForce()
    // an app that an agent started is not our child
    await pages
      .at(-1)
      ?.execute(() => {
        const tauri = Reflect.get(window, '__TAURI_INTERNALS__')
        void tauri.invoke('quit')
      })
      .catch(() => {})
  }

  return { name, folder, downloads, env, log, open, drive, stopByForce }
}

export type Place = Awaited<ReturnType<typeof newPlace>>
