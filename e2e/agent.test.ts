import { expect, it } from 'vitest'
import { openAgent } from './lib/agent.ts'
import { newPlace } from './lib/app.ts'
import { expectExport, item, press } from './lib/hands.ts'

it('lets an agent start the app and draw, and the person sees it', async () => {
  const place = await newPlace('agent')
  const agent = await openAgent(place)

  expect(await agent.tools()).toEqual([
    'check_diagram',
    'edit_diagram',
    'export_diagram',
    'get_diagram',
    'get_document',
    'import_asset',
    'list_projects',
    'open_project',
    'render_diagram',
    'search_kit',
    'tidy_diagram',
    'update_document',
  ])
  // nobody opened the app
  const opened = await agent.call('open_project', { name: 'Online store', create: true })
  const [project_id] = /[0-9a-f]{8}-[0-9a-f-]{27}/.exec(opened) ?? []
  const page = await place.drive()

  expect(await agent.call('search_kit', { project_id, texts: ['golang', 'postgres'] })).toMatch(
    /go "Go"[\s\S]*postgresql "PostgreSQL"/,
  )
  const edited = await agent.call('edit_diagram', {
    project_id,
    operations: [
      { op: 'add_group', ref: 'server', name: 'Server' },
      { op: 'add_component', ref: 'api', name: 'REST API', icon: 'go', group: 'server' },
      { op: 'add_component', ref: 'db', name: 'Orders', icon: 'postgresql', group: 'server' },
      { op: 'connect', from: 'api', to: 'db' },
    ],
  })
  expect(edited).toContain('revision')
  const text = await agent.call('get_diagram', { project_id })
  expect(text).toMatch(/"REST API" icon=go[\s\S]*"Orders" icon=postgresql/)
  const [, arrow] = /(#\w+) #\w+ > #\w+/.exec(text) ?? []

  await press(page, 'Online store')
  await item(page, 'REST API to Orders').waitForExist()
  // it arrives while the person looks
  await agent.call('edit_diagram', {
    project_id,
    operations: [{ op: 'add_component', name: 'Cache', icon: 'redis' }],
  })
  await item(page, 'Cache').waitForExist()
  // every place is chosen again, whatever came first
  await agent.call('tidy_diagram', { project_id })
  await expectExport(page, place, 'agent.png')

  // after the picture: each web view gives its own width to a text on an arrow
  await agent.call('edit_diagram', {
    project_id,
    operations: [{ op: 'update_connection', target: arrow, patch: { label: 'SQL' } }],
  })
  await item(page, 'REST API to Orders: SQL').waitForExist()
})
