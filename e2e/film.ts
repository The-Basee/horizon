import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import { openAgent } from './lib/agent.ts'
import { newPlace } from './lib/app.ts'
import { exportPng, item, press } from './lib/hands.ts'

/** Flow 2 of PRD-V0: an agent draws the architecture of Horizon, and the person looks. `pnpm readme:film` runs it. */
it('films an agent that draws Horizon', async () => {
  const pictures = resolve('e2e/results/film')
  mkdirSync(pictures, { recursive: true })
  const place = await newPlace('film')
  const agent = await openAgent(place)
  const opened = await agent.call('open_project', { name: 'Horizon', create: true })
  const [project_id] = /[0-9a-f]{8}-[0-9a-f-]{27}/.exec(opened) ?? []
  const page = await place.drive()
  await page.setWindowSize(1280, 800)
  const edit = async (...operations: object[]) => {
    const answer = await agent.call('edit_diagram', { project_id, operations })
    expect(answer).toContain('revision')
  }

  /** The id of an item that is already there, as the agent reads it. */
  const id = async (name: string) => {
    const text = await agent.call('get_diagram', { project_id })
    return new RegExp(`(#\\w+) "${name}"`).exec(text)?.[1] ?? name
  }

  await press(page, 'Horizon')
  // the diagram gets the place of the details
  await page.$('//button[starts-with(@aria-label, "Details")]').click()
  await page.execute(() => (document.activeElement as HTMLElement).blur())

  const shots: { file: string; at: number }[] = []
  let isFilming = true
  const filming = (async () => {
    while (isFilming) {
      const file = join(pictures, `${String(shots.length).padStart(4, '0')}.png`)
      const at = Date.now()
      await page.saveScreenshot(file)
      shots.push({ file, at })
    }
  })()
  // the time that a person needs to read, the only reason to wait here
  const look = (seconds: number) => new Promise((next) => setTimeout(next, seconds * 1000))

  await look(1.5)
  await edit(
    { op: 'add_component', ref: 'dev', name: 'Developer', icon: 'user' },
    { op: 'add_component', ref: 'agent', name: 'AI agent', icon: 'claude' },
    { op: 'add_group', ref: 'app', name: 'Horizon, on your computer' },
    { op: 'add_component', ref: 'ui', name: 'Interface', icon: 'react', group: 'app' },
    { op: 'add_component', ref: 'mcp', name: 'horizon-mcp', icon: 'rust', group: 'app' },
    { op: 'connect', from: 'dev', to: 'ui', label: 'draws' },
    { op: 'connect', from: 'agent', to: 'mcp', label: 'MCP' },
  )
  await look(3.5)
  const app = await id('Horizon, on your computer')
  await edit(
    { op: 'add_component', ref: 'core', name: 'Core', icon: 'rust', group: app },
    { op: 'add_component', ref: 'db', name: 'Projects', icon: 'sqlite', group: app },
    { op: 'connect', from: await id('Interface'), to: 'core', label: 'IPC' },
    { op: 'connect', from: await id('horizon-mcp'), to: 'core', label: 'socket' },
    { op: 'connect', from: 'core', to: 'db', label: 'SQL' },
  )
  await look(2)
  await press(page, 'Tidy up')
  await look(3)
  await edit(
    { op: 'add_component', ref: 'repository', name: 'Your repository', icon: 'github' },
    { op: 'connect', from: await id('Core'), to: 'repository', label: 'arch.md, SVG' },
  )
  await item(page, 'Your repository').waitForExist()
  await look(2)
  await press(page, 'Tidy up')
  await look(5)
  isFilming = false
  await filming

  const defects = await agent.call('check_diagram', { project_id })
  writeFileSync(join(pictures, 'check.txt'), defects)
  writeFileSync(join(pictures, 'shots.json'), JSON.stringify(shots))
  copyFileSync(await exportPng(page, place), join(pictures, 'diagram.png'))
})
