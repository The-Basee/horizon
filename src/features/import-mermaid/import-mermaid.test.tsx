import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Operation, ProjectSummary } from '@/ipc'
import { fakeLayout } from '@/test/fake-layout'
import { ImportMermaid } from './import-mermaid'

const PROJECT: ProjectSummary = {
  id: 'p1',
  diagram_id: 'd1',
  name: 'Shop',
  updated_at: 0,
  components: 0,
}

/** The Rust side. It gives an id to each `ref`, and can refuse from one batch on. */
let rust: { calls: string[]; batches: Operation[][]; refusesFrom: number }

beforeEach(() => {
  fakeLayout()
  rust = { calls: [], batches: [], refusesFrom: Number.POSITIVE_INFINITY }
  mockIPC((command, args) => {
    rust.calls.push(command)
    if (command === 'match_icons') {
      return (args as { names: string[] }).names.map((name) => (name === 'Go' ? 'go' : null))
    }
    if (command === 'get_assets') return []
    if (command === 'create_project') {
      return { ...PROJECT, id: 'new', diagram_id: 'd2', name: (args as { name: string }).name }
    }
    if (command !== 'apply_batch') return null
    const { operations } = args as { operations: Operation[] }
    if (rust.batches.length + 1 >= rust.refusesFrom) {
      throw { code: 'REFUSED', message: 'nothing was changed', problems: [] }
    }
    rust.batches.push(operations)
    const refs = operations.flatMap((operation) =>
      'ref' in operation ? (operation.ref ?? []) : [],
    )
    return {
      revision: 1,
      created: Object.fromEntries(refs.map((ref) => [ref, `id-${ref}`])),
      changed_ids: [],
    }
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function open(project: ProjectSummary | null = null) {
  const onClose = vi.fn()
  const onCreated = vi.fn()
  render(<ImportMermaid project={project} onClose={onClose} onCreated={onCreated} />)
  return { onClose, onCreated }
}

const paste = (value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Mermaid text' }), { target: { value } })
const button = (name: string | RegExp) => screen.getByRole('button', { name })

it('makes a project from a flowchart', async () => {
  const { onClose, onCreated } = open()
  expect(button('Create a project')).toBeDisabled()

  paste('---\ntitle: Store\n---\nflowchart LR\n subgraph s [Server]\n a[Go]\n end\n a -.-> b[Mail]')
  expect(await screen.findByText('2 components, 1 group, 1 connection.')).toBeInTheDocument()
  expect(await screen.findByRole('img', { name: 'Preview' })).toBeInTheDocument()
  await userEvent.click(button('Create a project'))

  await waitFor(() => expect(onCreated).toHaveBeenCalledExactlyOnceWith('new'))
  expect(onClose).toHaveBeenCalledOnce()
  expect(rust.batches).toMatchObject([
    [
      { op: 'add_group', ref: 'i00000', name: 'Server' },
      { op: 'add_component', ref: 'i00001', name: 'Go', icon: 'go', group: 'i00000' },
      { op: 'add_component', ref: 'i00002', name: 'Mail', icon: null, group: null },
      { op: 'connect', from: 'i00001', to: 'i00002', kind: 'async' },
    ],
    [{ op: 'set_diagram', title: 'Store', direction: 'LR' }],
  ])
})

it('adds to the open project, in several batches when it is large', async () => {
  open(PROJECT)
  const nodes = Array.from({ length: 300 }, (_, n) => `n${n}[Node ${n}]`)
  const lines = nodes.slice(1).map((_, n) => `n${n} --> n${n + 1}`)
  paste(['flowchart LR', ...nodes, ...lines].join('\n'))
  await screen.findByText('300 components, 299 connections.')

  await userEvent.click(button('Add to Shop'))

  await waitFor(() => expect(rust.batches.map((batch) => batch.length)).toEqual([500, 99]))
  // a name of the first batch is an id in the second
  expect(rust.batches[1]?.[0]).toMatchObject({ op: 'connect', from: 'id-i00200', to: 'id-i00201' })
  expect(rust.calls).not.toContain('create_project')
})

it('leaves nothing behind when it is refused, and says why', async () => {
  rust.refusesFrom = 2
  const { onClose, onCreated } = open()
  const nodes = Array.from({ length: 500 }, (_, n) => `n${n}[Node ${n}]`)
  paste(['flowchart LR', ...nodes, 'n0 --> n1'].join('\n'))
  await screen.findByText('500 components, 1 connection.')

  await userEvent.click(button('Create a project'))

  expect(await screen.findByRole('alert')).toHaveTextContent('nothing was changed')
  expect(rust.calls.slice(-3)).toEqual(['undo', 'delete_project', 'delete_project_forever'])
  expect(onClose).not.toHaveBeenCalled()
  expect(onCreated).not.toHaveBeenCalled()
})

it('opens a Markdown file and lets the person choose a diagram', async () => {
  open()
  const file = new File(
    ['```mermaid\nflowchart LR\n a --> b\n```\n```mermaid\nsequenceDiagram\n A->>B: Hi\n```\n'],
    'design.md',
  )

  await userEvent.upload(screen.getByLabelText('Mermaid file'), file)
  await screen.findByText('2 components, 1 connection.')
  await userEvent.click(screen.getByRole('radio', { name: '2' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('flowcharts only')

  await userEvent.click(screen.getByRole('radio', { name: '1' }))
  await screen.findByText('2 components, 1 connection.')
  await userEvent.click(button('Create a project'))
  // no title: the name of the file
  await waitFor(() => expect(rust.batches.at(-1)).toMatchObject([{ title: 'design' }]))
})
