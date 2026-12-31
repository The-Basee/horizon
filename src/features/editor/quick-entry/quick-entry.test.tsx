import { mockIPC } from '@tauri-apps/api/mocks'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Diagram, KitHit } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { QuickEntry } from './quick-entry'

const POSTGRES: KitHit = {
  key: 'postgresql',
  name: 'PostgreSQL',
  category: 'database',
  pack: 'tech',
}
const API = { id: 'api', name: 'API' }

let kitError: unknown
const apply = vi.fn()
const onAdded = vi.fn()
const onLeave = vi.fn()

beforeEach(() => {
  kitError = null
  vi.resetAllMocks()
  apply.mockResolvedValue({ c0: 'new' })
  mockIPC((command, args) => {
    if (command === 'match_icons') {
      if (kitError) throw kitError
      const { names } = args as { names: string[] }
      return names.map((name) => (name.toLowerCase() === 'postgres' ? 'postgresql' : null))
    }
    return command === 'search_kit' ? [POSTGRES] : []
  })
})

function open(diagram: Diagram = { components: [API] }) {
  useDiagramStore.setState({ diagram })
  render(<QuickEntry projectId="p" apply={apply} onAdded={onAdded} onLeave={onLeave} />)
}
const field = () => screen.getByRole('textbox', { name: 'Write a connection' })

it('opens with Q, shows what is new and what is there, and sends it with Enter', async () => {
  open()

  await userEvent.keyboard('qapi > postgres: SQL')

  expect(field()).toHaveValue('api > postgres: SQL')
  expect(await screen.findByText('PostgreSQL')).toBeVisible()
  const items = screen.getAllByRole('listitem').map(({ textContent }) => textContent)
  expect(items).toEqual(['=Already there:API', '+New:PostgreSQL'])

  await userEvent.keyboard('{Enter}')

  expect(apply).toHaveBeenCalledExactlyOnceWith([
    expect.objectContaining({ op: 'add_component', name: 'PostgreSQL', icon: 'postgresql' }),
    expect.objectContaining({ op: 'connect', from: 'api', to: 'c0', label: 'SQL' }),
  ])
  expect(onAdded).toHaveBeenCalledWith(['new'])
  // ready for the next line
  expect(field()).toHaveValue('')
  expect(field()).toHaveFocus()
})

it('waits for the icons when Enter comes first', async () => {
  open()

  await userEvent.type(field(), 'postgres{Enter}')

  await vi.waitFor(() =>
    expect(apply).toHaveBeenCalledWith([expect.objectContaining({ icon: 'postgresql' })]),
  )
})

it('error_position: creates nothing from a text with a problem, and says where it is', async () => {
  open()

  await userEvent.click(field())
  await userEvent.paste('a > b\nb >')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await userEvent.keyboard('{Enter}')

  expect(screen.getByRole('alert')).toHaveTextContent('Line 2, column 4: Write a name here.')
  expect(apply).not.toHaveBeenCalled()
})

it('sends pasted lines as one batch', async () => {
  open({})

  await userEvent.click(field())
  await userEvent.paste('a > b\nb > c')
  await userEvent.keyboard('{Enter}')

  await vi.waitFor(() => expect(apply).toHaveBeenCalledTimes(1))
  expect(apply.mock.calls[0]?.[0]).toHaveLength(5)
})

it('asks which one when names are equal, with the keyboard alone', async () => {
  open({ components: [API, { id: 'other', name: 'Api', subtitle: 'Go' }] })

  await userEvent.type(field(), 'api > b')
  await screen.findByRole('group', { name: 'Which api?' })
  await userEvent.keyboard('{Enter}')
  expect(apply).not.toHaveBeenCalled()
  await vi.waitFor(() => expect(screen.getByRole('button', { name: /in no group/ })).toHaveFocus())
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  expect(field()).toHaveFocus()
  await userEvent.keyboard('{Enter}')

  await vi.waitFor(() =>
    expect(apply.mock.calls[0]?.[0].at(-1)).toMatchObject({ from: 'other', to: 'c0' }),
  )
})

it('keeps the text and says why when it was not saved, and creates nothing without the kit', async () => {
  open()
  apply.mockRejectedValue({ kind: 'Internal', message: 'the disk is full' })

  await userEvent.type(field(), 'b{Enter}')
  expect(await screen.findByRole('alert')).toBeVisible()
  expect(field()).toHaveValue('b')

  apply.mockClear()
  kitError = { kind: 'Internal', message: 'no kit' }
  await userEvent.type(field(), 'c{Enter}')
  expect(await screen.findByRole('alert')).toBeVisible()
  expect(apply).not.toHaveBeenCalled()
})

it('leaves with Escape', async () => {
  open()

  await userEvent.type(field(), 'api >{Escape}')

  expect(field()).toHaveValue('')
  expect(onLeave).toHaveBeenCalled()
})
