import { mockIPC } from '@tauri-apps/api/mocks'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import type { AppError, KitIcon, ProjectSummary } from '@/ipc'
import { loadKit, useKitStore } from '@/stores/kit-store'
import { dropFiles } from '@/test/drag-files'
import { fakeProject } from '@/test/fake-projects'
import { useImportStore } from '..'
import { Kit } from './kit'

const icon = (key: string, name: string, category: string | null, more = {}): KitIcon => ({
  key,
  name,
  category,
  pack: 'tech',
  source: `npm:simple-icons@16.42.0#${key}`,
  licence: 'CC0-1.0',
  terms_url: null,
  ...more,
})
const added = { pack: null, source: null, licence: null }
const ICONS = [
  icon('kafka', 'Kafka', 'messaging'),
  icon('postgresql', 'PostgreSQL', 'database', { terms_url: 'https://www.postgresql.org/about' }),
  icon('redis', 'Redis', 'database'),
  icon('nginx', 'Nginx', 'network'),
  icon('user', 'User', 'people', { pack: 'generic' }),
  icon('illustration:doctor', 'Doctor', 'people', { pack: 'illustrations' }),
]
const project = fakeProject({ name: 'payments' })

let icons: KitIcon[]
let recent: string[]
let sent: unknown[]
let imported: string[]
let refused: AppError | null

beforeEach(() => {
  icons = ICONS
  recent = []
  sent = []
  imported = []
  useImportStore.setState(useImportStore.getInitialState(), true)
  refused = null
  useKitStore.setState({ list: null, failure: null })
  mockIPC(
    (command, args) => {
      if (refused) throw refused
      if (command === 'list_kit') {
        return {
          packs: [
            { id: 'tech', name: 'Technologies', has_trademarks: true },
            { id: 'generic', name: 'Generic', has_trademarks: false },
            { id: 'illustrations', name: 'Illustrations', has_trademarks: false },
            { id: 'clouds', name: 'Clouds', has_trademarks: true },
          ],
          icons,
        }
      }
      if (command === 'search_kit') {
        const { text } = args as { text: string }
        return icons.filter(({ key, name }) =>
          text ? name.toLowerCase().includes(text) : recent.includes(key),
        )
      }
      if (command === 'apply_batch') {
        sent.push(args)
        return { created: {} }
      }
      if (command === 'import_asset') imported.push((args as { fileName: string }).fileName)
      return []
    },
    { shouldMockEvents: true },
  )
})

async function open(shown: ProjectSummary | null = project) {
  await loadKit(shown?.id ?? null)
  render(<Kit project={shown} />)
  // the last icons used are read once
  await waitFor(() => expect(screen.getByRole('listbox')).toBeInTheDocument())
}
const names = () => screen.getAllByRole('option').map(({ textContent }) => textContent)
const details = () => within(screen.getByRole('complementary', { name: 'Icon details' }))
const tab = (name: string) => screen.getByRole('radio', { name })

it('lists the first pack by category, with the first icon selected', async () => {
  await open()

  expect(
    within(screen.getByRole('group', { name: 'Databases' }))
      .getAllByRole('option')
      .map(({ textContent }) => textContent),
  ).toEqual(['PostgreSQL', 'Redis'])
  expect(names()).toEqual(['PostgreSQL', 'Redis', 'Kafka', 'Nginx'])
  expect(details().getByRole('heading', { name: 'PostgreSQL' })).toBeInTheDocument()
})

it('shows the licence, the source and the owner of an icon', async () => {
  await open()

  expect(details().getByText('Simple Icons')).toBeInTheDocument()
  expect(details().getByText('CC0 1.0')).toBeInTheDocument()
  expect(details().getByText('Its owner')).toBeInTheDocument()
  expect(details().getByText('www.postgresql.org/about')).toBeInTheDocument()

  await userEvent.click(tab('Generic'))
  expect(names()).toEqual(['User'])
  expect(details().queryByText('Its owner')).not.toBeInTheDocument()
})

it('adds an icon with the keyboard alone', async () => {
  await open()

  await userEvent.keyboard('/')
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveFocus()
  await userEvent.keyboard('{ArrowDown}{ArrowRight}{Enter}')

  expect(await screen.findByText('Redis is in payments.')).toBeInTheDocument()
  expect(sent).toEqual([
    {
      diagramId: 'd',
      operations: [{ op: 'add_component', name: 'Redis', subtitle: 'Database', icon: 'redis' }],
      expectedRevision: null,
    },
  ])
})

it('shows an illustration larger and without a card, and adds it in its own form', async () => {
  await open()

  expect(details().getByText('Shown as')).toBeInTheDocument()
  expect(screen.getByRole('option', { name: 'PostgreSQL' })).not.toHaveAttribute('data-large')
  await userEvent.click(tab('Illustrations'))
  expect(screen.getByRole('option', { name: 'Doctor' })).toHaveAttribute('data-large')
  expect(details().queryByText('Shown as')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Add to payments' }))

  expect(await screen.findByText('Doctor is in payments.')).toBeInTheDocument()
  expect(sent).toMatchObject([
    { operations: [{ icon: 'illustration:doctor', form: 'illustration' }] },
  ])
})

it('says why an icon was not added', async () => {
  await open()
  refused = { code: 'NOT_FOUND', message: 'this diagram does not exist', problems: [] } as AppError

  await userEvent.click(screen.getByRole('button', { name: 'Add to payments' }))

  expect(await screen.findByText('this diagram does not exist')).toBeInTheDocument()
})

it('cannot add without a project', async () => {
  await open(null)

  expect(screen.getByRole('button', { name: 'Add to a diagram' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled()
  await userEvent.dblClick(screen.getByRole('option', { name: 'Redis' }))
  expect(sent).toEqual([])
})

it('searches the open pack, then everywhere', async () => {
  await open()

  await userEvent.type(screen.getByRole('searchbox'), 'user')
  await userEvent.click(await screen.findByRole('button', { name: 'Search everywhere' }))

  expect(names()).toEqual(['User'])
  expect(screen.getByRole('searchbox')).toHaveFocus()
  expect(tab('Technologies')).not.toBeChecked()
  await userEvent.clear(screen.getByRole('searchbox'))
  await waitFor(() => expect(names()).toContain('PostgreSQL'))
  expect(tab('Technologies')).toBeChecked()
})

it('lists the icons of the project, and the last ones used', async () => {
  icons = [...ICONS, icon('id', 'Our logo', null, added)]
  recent = ['redis']
  await open()

  await userEvent.click(tab('Yours'))
  expect(names()).toEqual(['Our logo'])
  expect(details().getAllByText('Added by you')).toHaveLength(2)

  await userEvent.click(await screen.findByRole('radio', { name: 'Recent' }))
  expect(names()).toEqual(['Redis'])
})

it('opens the images of the project, with the button or with files that are dropped', async () => {
  await open()

  await userEvent.click(screen.getByRole('button', { name: 'Import' }))
  expect(useImportStore.getState().openId).toBe('p')

  useImportStore.setState({ openId: null })
  await dropFiles(screen.getByRole('listbox'), 'logo.svg')
  expect(useImportStore.getState().openId).toBe('p')
  await waitFor(() => expect(imported).toEqual(['logo.svg']))
})

it('draws only a part of a large pack', async () => {
  icons = Array.from({ length: 5000 }, (_, at) => icon(`icon-${at}`, `Icon ${at}`, 'database'))
  await open()

  expect(screen.getAllByRole('option').length).toBeLessThan(50)
  expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-setsize', '5000')
  screen.getByRole('listbox').focus()
  await userEvent.keyboard('{End}')
  await waitFor(() =>
    expect(screen.getByRole('option', { name: 'Icon 4999' })).toHaveAttribute(
      'aria-selected',
      'true',
    ),
  )
  expect(screen.getByRole('listbox')).toHaveAttribute(
    'aria-activedescendant',
    screen.getByRole('option', { name: 'Icon 4999' }).id,
  )
})

it('says why the kit cannot be read, and tries again', async () => {
  refused = { code: 'INTERNAL', message: 'install Horizon again', problems: [] } as AppError
  await loadKit(null)
  render(<Kit project={null} />)
  expect(screen.getByRole('alert')).toHaveTextContent('install Horizon again')

  refused = null
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByRole('listbox')).toBeInTheDocument()
})

it('offers the official packs on the tab of the clouds', async () => {
  await open(null)
  await userEvent.click(tab('Clouds'))
  await userEvent.click(screen.getByRole('button', { name: 'Import the official pack' }))
  expect(await screen.findByRole('dialog', { name: 'Official cloud icons' })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')

  icons = [...ICONS, icon('aws:aws-lambda', 'AWS Lambda', 'AWS Compute', { pack: 'clouds' })]
  await act(() => loadKit(null))

  expect(names()).toEqual(['AWS Lambda'])
  expect(screen.getByRole('button', { name: 'Official packs' })).toBeInTheDocument()
})
