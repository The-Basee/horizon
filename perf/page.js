// Plays the person in the window of the app, and measures. scripts/perf.mjs puts `job` before this text.
// The answer is the title of the page: the app prints it.
/* global job */
window.addEventListener('DOMContentLoaded', async () => {
  const answer = (value) => {
    document.title = JSON.stringify(value)
  }
  // nothing is drawn then, so nothing can be measured: the script starts again
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) answer({ error: 'the window was hidden', isHidden: true })
  })
  const call = (command, args) => window.__TAURI_INTERNALS__.invoke(command, args)
  const frame = () => new Promise((next) => requestAnimationFrame(next))
  const wait = (ms) => new Promise((next) => setTimeout(next, ms))
  const all = (selector) => [...document.querySelectorAll(selector)]
  const components = () => all('.react-flow__node-component')

  /** Looks at each frame, so that the answer is never later than what is seen. */
  async function until(what, ask, longest = job.isServer ? 120_000 : 20_000) {
    answer({ step: what })
    const end = performance.now() + longest
    while (performance.now() < end) {
      const found = ask()
      if (found) return found
      await frame()
    }
    throw new Error(`not seen: ${what}`)
  }
  async function time(work) {
    const start = performance.now()
    if (job.slow) await wait(job.slow)
    await work()
    await frame()
    return performance.now() - start
  }
  const button = (name, inside = document) =>
    [...inside.querySelectorAll('button')].find((it) => [it.title, it.ariaLabel, it.textContent.trim()].includes(name))
  const press = async (name, inside) => (await until(name, () => button(name, inside))).click()
  const key = (key) => {
    for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }))
  }

  const open = (count) =>
    time(async () => {
      await press(`Perf ${count}`)
      await until(`${count} components`, () => components().length === count)
    })

  /** The frames in a second while `step` runs at each one. Fails when nothing moved: it would measure nothing. */
  async function frames(step, placeOf) {
    answer({ step: `frames of ${step.name || 'drag'}` })
    const before = placeOf()
    let count = 0
    let hasMoved = false
    const start = await frame()
    let now = start
    while (now - start < 1500) {
      step(count)
      if (job.slow) await wait(job.slow)
      now = await frame()
      count += 1
      // at each frame: a zoom goes in and out, and can end where it began
      hasMoved ||= placeOf() !== before
    }
    if (!hasMoved) throw new Error(`nothing moved: ${step.name || 'drag'}`)
    return (count * 1000) / (now - start)
  }
  const view = () => document.querySelector('.react-flow__viewport').style.transform
  const wheel = (options) =>
    document.querySelector('.react-flow__pane').dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: 700, clientY: 400, ...options }),
    )
  const pan = (count) => wheel({ deltaX: Math.floor(count / 30) % 2 ? -20 : 20, deltaY: 5 })
  const zoom = (count) => wheel({ deltaY: Math.floor(count / 30) % 2 ? -4 : 4, ctrlKey: true })

  async function drag() {
    // the canvas arrives first: what is taken before is not what stays
    await wait(600)
    // the one with the most arrows is the slowest
    const node = components().find((it) => it.dataset.id === job.busiest) ?? components()[0]
    const { x, y, width, height } = node.getBoundingClientRect()
    const mouse = (type, by) =>
      (type === 'mousedown' ? node : window).dispatchEvent(
        new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: x + width / 2 + by, clientY: y + height / 2 + by }),
      )
    mouse('mousedown', 0)
    const speed = await frames((count) => mouse('mousemove', 10 + (count % 60) * 4), () => node.style.transform)
    // the next measure finds everything in its place
    key('Escape')
    mouse('mouseup', 0)
    return speed
  }

  async function search() {
    key('a')
    const field = await until('the box to add', () => document.querySelector('input[placeholder^="Type a name"]'))
    const write = (text) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, text)
      field.dispatchEvent(new InputEvent('input', { bubbles: true }))
    }
    const times = []
    for (const [text, name] of [['postgres', 'PostgreSQL'], ['redis', 'Redis'], ['kube', 'Kubernetes'], ['docker', 'Docker'], ['rabbit', 'RabbitMQ']]) {
      write('')
      await wait(200)
      times.push(
        await time(async () => {
          write(text)
          await until(name, () => all('[role=option]').some((it) => it.textContent.includes(name)))
        }),
      )
    }
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await until('the box closed', () => !field.isConnected)
    return times.toSorted((a, b) => a - b)[2]
  }

  async function png() {
    await press('Export')
    const dialog = await until('the export', () => document.querySelector('[role=dialog]'))
    const ready = await until('the picture is ready', () => {
      const it = button('Export PNG', dialog)
      return it && !it.disabled && it
    })
    return time(async () => {
      ready.click()
      await until('the file', () => dialog.textContent.includes('Saved as'))
    })
  }

  /** Makes the projects, each with its layout: the app gives up after 5 s, and a slow server takes longer. */
  async function seed() {
    for (const { count, items, connections, geometry } of job.diagrams) {
      const { diagram_id: diagramId } = await call('create_project', { name: `Perf ${count}`, template: null })
      const ids = {}
      let revision
      for (const list of [items, connections])
        for (let at = 0; at < list.length; at += 400) {
          const operations = list.slice(at, at + 400).map((it) => {
            const known = { ...it }
            for (const field of ['group', 'from', 'to']) if (ids[it[field]]) known[field] = ids[it[field]]
            return known
          })
          const result = await call('apply_batch', { diagramId, operations, expectedRevision: null })
          Object.assign(ids, result.created)
          revision = result.revision
        }
      const places = geometry.replaceAll(/"(c\d+-[0-9a-f]{8})"/g, (_, ref) => `"${ids[ref]}"`)
      await call('save_layout', { diagramId, revision, geometry: places })
      if (!(await call('get_diagram', { diagramId })).geometry) throw new Error(`the layout of ${count} was not saved`)
      answer({ step: `${count} components are saved` })
      await wait(50)
    }
    // the app opens on its last project, and the start is measured up to Home
    await call('save_project_on_screen', { id: null })
  }

  async function measure() {
    if (job.slow) await wait(job.slow)
    const first = await frame()
    for (let count = 0; count < 10; count++) await frame()
    const length = ((await frame()) - first) / 11
    answer({ step: `a frame takes ${Math.round(length)} ms, ${document.visibilityState}, focus ${document.hasFocus()}` })
    // a server without a graphics card is that slow
    if (length > 100 && !job.isServer) throw new Error('the system does not draw the window: is it covered, or the screen off?')
    await until('Home', () => !document.querySelector('[data-testid=splash]') && document.querySelector('h1'))
    await frame()
    const values = { start: Date.now() - job.startedAt }
    values.open40 = await open(40)
    values.drag40 = await drag()
    values.search = await search()
    values.png40 = await png()
    document.querySelector('[role=dialog]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await until('the export closed', () => !document.querySelector('[role=dialog]'))
    await open(100)
    await wait(600)
    values.pan100 = await frames(pan, view)
    values.zoom100 = await frames(zoom, view)
    if (job.isLarge) {
      values.open500 = await open(500)
      await wait(600)
      values.pan500 = await frames(pan, view)
      values.zoom500 = await frames(zoom, view)
      values.says500 = all('[role=status]').map((it) => it.textContent).join(' ')
    }
    return values
  }

  try {
    answer({ ok: await (job.kind === 'seed' ? seed() : measure()) })
  } catch (error) {
    // the web view of Linux cuts a title at 1,000 characters
    answer({ error: (error instanceof Error ? error.message : JSON.stringify(error)).slice(0, 400) })
  }
})
