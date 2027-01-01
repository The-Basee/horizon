import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type Diagram, events, type Operation } from '@/ipc'
import { fakeLayout } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const NAMES = ['Web', 'API', 'Queue', 'Worker']
const DIAGRAM: Diagram = { components: NAMES.map((name) => ({ id: name.toLowerCase(), name })) }

/** The Rust side: every diagram since the start. */
let rust: { history: Diagram[]; savedAt: number; revision: number; batches: Operation[][] }
const now = () => rust.history.at(-1) ?? {}

function apply(diagram: Diagram, operation: Operation): Diagram {
  const { groups = [], components = [] } = diagram
  switch (operation.op) {
    case 'add_group': {
      const { name, color, group } = operation
      return { ...diagram, groups: [...groups, { id: 'group', name, color, group } as never] }
    }
    case 'move_to_group': {
      const { target, group } = operation
      const move = <Item extends { id: string }>(item: Item) =>
        item.id === target ? { ...item, group } : item
      return { ...diagram, groups: groups.map(move), components: components.map(move) }
    }
    case 'update_group':
      return { ...diagram, groups: groups.map((group) => ({ ...group, ...operation.patch })) }
    case 'remove_group':
      return {
        ...diagram,
        groups: groups.filter(({ id }) => id !== operation.target),
        components: components.map((item) => ({ ...item, group: null })),
      }
    default:
      return diagram
  }
}

async function changed() {
  rust.revision += 1
  const { revision } = rust
  await events.diagramChanged.emit({ diagram_id: ID, revision, actor: 'user', changed_ids: [] })
  return revision
}

const CHANGE = { id: 'batch', text: 'Changed something', actor: 'user' }

beforeEach(() => {
  fakeLayout()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // jsdom gives no size
  for (const [side, size] of [
    ['Width', 1000],
    ['Height', 600],
  ] as const) {
    vi.spyOn(HTMLElement.prototype, `client${side}`, 'get').mockReturnValue(size)
    vi.spyOn(HTMLElement.prototype, `offset${side}`, 'get').mockReturnValue(size)
  }
  rust = { history: [DIAGRAM], savedAt: 0, revision: 1, batches: [] }
  mockIPC(
    async (command, args) => {
      if (command === 'get_diagram') {
        return { diagram: now(), revision: rust.revision, geometry: null }
      }
      if (command === 'get_drawing' || command === 'get_assets') return []
      if (command === 'match_icons') {
        return (args as { names: string[] }).names.map((name) =>
          name === 'Docker' ? 'docker' : null,
        )
      }
      if (command === 'recent_changes') {
        return rust.history.length > 1 ? [{ ...CHANGE, at: rust.savedAt }] : []
      }
      if (command === 'undo') {
        rust.history.pop()
        return { revision: await changed(), changed_ids: [], change: { ...CHANGE, at: 0 } }
      }
      if (command !== 'apply_batch') return null
      const { operations } = args as { operations: Operation[] }
      rust.batches.push(operations)
      rust.savedAt = Date.now()
      rust.history.push(operations.reduce(apply, now()))
      return { revision: await changed(), created: { group: 'group' }, changed_ids: [] }
    },
    { shouldMockEvents: true },
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const node = (name: string) =>
  screen.findByRole('group', { name: (label) => label.replace(', selected', '') === name })
const press = (key: string, options = {}) => fireEvent.keyDown(document.body, { key, ...options })
const details = () => within(screen.getByRole('complementary', { name: 'Details' }))

/** Opens the diagram and selects these components. */
async function openWith(names: string[]) {
  render(<Views project={PROJECT} isPanelOpen onLeave={() => {}} />)
  await screen.findByRole('application', { name: 'Diagram' })
  for (const name of names) {
    const element = await node(name)
    // before each click: the canvas can start to listen to the keys after the first one
    fireEvent.keyDown(document, { key: 'Shift' })
    // the canvas takes a click only after it has measured what it shows
    await waitFor(() => {
      if (!element.getAttribute('aria-label')?.includes('selected')) {
        fireEvent.click(element, { shiftKey: true })
      }
      expect(element).toHaveAccessibleName(`${name}, selected`)
    })
  }
  fireEvent.keyUp(document, { key: 'Shift' })
  for (const name of names) expect(await node(name)).toHaveAccessibleName(`${name}, selected`)
}
const naming = () =>
  waitFor(() => {
    const field = screen
      .getAllByRole('textbox', { name: 'Name' })
      .find((element) => element.closest('.react-flow'))
    expect(field).toHaveFocus()
  })

it('groups four selected components with G, and names the group', async () => {
  await openWith(NAMES)

  press('g')
  await naming()
  await userEvent.keyboard('Docker{Enter}')

  await node('Docker')
  expect(rust.batches[0]).toHaveLength(5)
  expect(now().components?.map(({ group }) => group)).toEqual(Array(4).fill('group'))
  // the name gives the icon
  expect(now().groups).toMatchObject([{ name: 'Docker', color: 'slate', icon: 'docker' }])
})

it('gives an icon to a new group only', async () => {
  rust.history = [{ ...DIAGRAM, groups: [{ id: 'group', name: 'Backend' }] }]
  await openWith([])

  fireEvent.doubleClick(await node('Backend'))
  await naming()
  await userEvent.keyboard('Docker{Enter}')

  await waitFor(() => expect(rust.batches).toHaveLength(1))
  expect(rust.batches[0]).toEqual([
    { op: 'update_group', target: 'group', patch: { name: 'Docker' } },
  ])
})

it('delete_keeps_members: and one undo brings the group back', async () => {
  await openWith(['Web', 'API'])
  await userEvent.click(details().getByRole('button', { name: 'New group' }))
  await naming()
  await userEvent.keyboard('{Escape}')
  const grouped = now()

  await userEvent.click(details().getByRole('button', { name: 'Delete group' }))

  await waitFor(() => expect(screen.queryByRole('group', { name: /^Group/ })).toBeNull())
  expect(now().components).toHaveLength(4)
  expect(await details().findByRole('heading', { name: 'Diagram' })).toBeInTheDocument()
  press('z', { ctrlKey: true })
  await waitFor(() => expect(now()).toBe(grouped))
})

it('deletes a group with the key, or with all it holds', async () => {
  rust.history = [{ ...DIAGRAM, groups: [{ id: 'group', name: 'Backend' }] }]
  await openWith(['Backend'])

  press('Delete')
  await waitFor(() => expect(rust.batches).toEqual([[{ op: 'remove_group', target: 'group' }]]))
  press('z', { ctrlKey: true })
  await node('Backend')
  await waitFor(() => {
    fireEvent.click(screen.getByRole('group', { name: /^Backend/ }))
    expect(details().getByRole('button', { name: 'Delete with content' })).toBeInTheDocument()
  })
  await userEvent.click(details().getByRole('button', { name: 'Delete with content' }))

  await waitFor(() => expect(rust.batches).toHaveLength(2))
  expect(rust.batches[1]).toEqual([
    { op: 'remove_group', target: 'group', content: 'with_content' },
  ])
})

it('says that groups cannot be deeper, and changes nothing', async () => {
  const groups = NAMES.concat('Last').map((name, index, all) => ({
    id: `in-${name}`,
    name: `In ${name}`,
    group: index ? `in-${all[index - 1]}` : null,
  }))
  rust.history = [{ groups, components: [{ id: 'web', name: 'Web', group: 'in-Last' }] }]
  await openWith(['Web'])

  press('g')

  expect(await screen.findByText(/groups go at most 5 levels deep/)).toBeVisible()
  expect(rust.batches).toEqual([])
})
