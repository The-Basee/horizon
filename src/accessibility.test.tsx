import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from '@/app'
import { closeMermaid } from '@/features/import-mermaid'
import { fakeLayout } from '@/test/fake-layout'
import { fakeProjects } from '@/test/fake-projects'

beforeEach(() => {
  fakeLayout()
  for (const side of ['clientWidth', 'offsetWidth'] as const)
    vi.spyOn(HTMLElement.prototype, side, 'get').mockReturnValue(1000)
  for (const side of ['clientHeight', 'offsetHeight'] as const)
    vi.spyOn(HTMLElement.prototype, side, 'get').mockReturnValue(600)
  fakeProjects('store')
  // what index.html has
  document.title = 'Horizon'
  document.documentElement.lang = 'en'
})
// its dialog hides the next app
afterEach(closeMermaid)

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const open = async () => {
  render(<App />)
  await userEvent.click(await button('store'))
  await screen.findByRole('group', { name: /^REST API/ })
}
const run = async (command: string) => {
  await userEvent.click(await button(/^Search or run/))
  await userEvent.keyboard(`${command}{Enter}`)
}

/** How a person comes to each screen. */
const SCREENS: Record<string, () => Promise<unknown>> = {
  home: async () => render(<App />),
  kit: async () => {
    render(<App />)
    await userEvent.click(await button(/^Kit/))
  },
  trash: async () => {
    render(<App />)
    await userEvent.click(await button(/^Trash/))
  },
  agents: async () => {
    render(<App />)
    await userEvent.click(await button('Connect an AI agent'))
  },
  canvas: open,
  both: async () => {
    await open()
    await userEvent.click(screen.getByRole('radio', { name: 'Both' }))
  },
  document: async () => {
    await open()
    await userEvent.click(screen.getByRole('radio', { name: 'Document' }))
  },
  add: async () => {
    await open()
    await userEvent.keyboard('a')
    await screen.findByRole('combobox')
  },
  panel: async () => {
    await open()
    // d3 wants a real window for the press of a pointer
    fireEvent.click(screen.getByRole('group', { name: /^REST API/ }))
  },
  text: async () => {
    await open()
    await userEvent.click(await button('Read the diagram as text'))
  },
  export: async () => {
    await open()
    await userEvent.click(await button('Export'))
    await screen.findByRole('dialog')
  },
  mermaid: async () => {
    render(<App />)
    await run('Import a Mermaid')
    await screen.findByRole('dialog')
  },
  backups: async () => {
    render(<App />)
    await run('Back up')
    await screen.findByRole('dialog')
  },
  about: async () => {
    render(<App />)
    await run('About')
    await screen.findByRole('dialog')
  },
  help: async () => {
    render(<App />)
    await run('Keyboard shortcuts')
    await screen.findByRole('dialog')
  },
}

it.each(Object.entries(SCREENS))('axe_all_screens: %s', async (_, arrive) => {
  await arrive()
  await waitFor(() => expect(screen.queryByTestId('splash')).not.toBeInTheDocument())

  // jsdom draws nothing, so it knows neither colours nor sizes: docs/accessibility.md says how those are checked
  const { violations } = await axe.run(document, {
    rules: { 'color-contrast': { enabled: false }, 'target-size': { enabled: false } },
  })

  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([])
})

it('dialog_focus_returns', async () => {
  await open()
  for (const name of ['Export', /^Search or run/]) {
    const from = await button(name)
    from.focus()
    await userEvent.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(from).toHaveFocus())
  }
})

it('canvas_list_matches_diagram', async () => {
  await open()
  const start = await button('Read the diagram as text')
  start.focus()
  await userEvent.keyboard('{Enter}')

  const list = within(await screen.findByRole('region', { name: 'The diagram as text' }))
  expect(list.getAllByRole('listitem').map((item) => item.firstChild?.textContent)).toEqual([
    'Web app. Connects to REST API, HTTPS.',
    'Server, group',
    'REST API, in Server.',
  ])
  await userEvent.tab()
  expect(await screen.findByRole('group', { name: 'Web app, selected' })).toBeInTheDocument()

  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('region', { name: 'The diagram as text' })).not.toBeInTheDocument()
})
