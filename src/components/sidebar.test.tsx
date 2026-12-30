import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Box } from 'lucide-react'
import { act, type ComponentProps } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { Sidebar, type SidebarProject } from './sidebar'

const project = (id: string, more: Partial<SidebarProject> = {}): SidebarProject => ({
  id,
  name: id,
  color: 'blue',
  icon: Box,
  isLinkedToCode: true,
  ...more,
})

function renderSidebar(props: Partial<ComponentProps<typeof Sidebar>> = {}) {
  const onOpen = vi.fn()
  const onSearch = vi.fn()
  render(<Sidebar place="home" onOpen={onOpen} onSearch={onSearch} {...props} />)
  return { onOpen, onSearch }
}

/** Stands for a window of this width. Answers `(max-width: Npx)`, and gives back what resizes it. */
function fakeWindow(width: number) {
  const windowSize = Object.assign(new EventTarget(), { width })
  vi.stubGlobal('matchMedia', (query: string) => {
    const most = Number(query.match(/max-width: (\d+)px/)?.[1])
    return {
      get matches() {
        return windowSize.width <= most
      },
      addEventListener: windowSize.addEventListener.bind(windowSize),
      removeEventListener: windowSize.removeEventListener.bind(windowSize),
    }
  })
  return (next: number) =>
    act(() => {
      windowSize.width = next
      windowSize.dispatchEvent(new Event('change'))
    })
}

afterEach(() => vi.unstubAllGlobals())

it('sidebar_keyboard: every row is reached with Tab, in order, and used with Enter', async () => {
  const { onOpen, onSearch } = renderSidebar({
    projects: [project('api'), project('notes', { isLinkedToCode: false })],
    counts: { home: 2, kit: 200, trash: 1 },
    agent: { name: 'Claude Code', state: 'Connected' },
    onLinkFolder: vi.fn(),
  })
  const names: string[] = []

  for (let i = 0; i < 11; i++) {
    await userEvent.tab()
    names.push(
      document.activeElement?.getAttribute('title') ?? document.activeElement?.textContent ?? '',
    )
    if (i > 0) await userEvent.keyboard('{Enter}')
    // Enter closed the section: open it again so that its projects stay reachable
    if (document.activeElement?.getAttribute('aria-expanded') === 'false')
      await userEvent.keyboard('{Enter}')
  }

  expect(names).toEqual([
    'Fold the sidebar',
    'Search or run',
    'Home',
    'Kit',
    'Linked to code',
    'Link a folder of code',
    'api',
    'On this computer',
    'notes',
    'Trash',
    'Claude Code',
  ])
  expect(onSearch).toHaveBeenCalledOnce()
  expect(onOpen.mock.calls.flat()).toEqual([
    'home',
    'kit',
    { projectId: 'api' },
    { projectId: 'notes' },
    'trash',
    'agents',
  ])
})

it('sidebar_folds: the button folds it, and every row keeps its name', async () => {
  fakeWindow(1280)
  const { onOpen } = renderSidebar({ projects: [project('api')] })

  await userEvent.click(screen.getByRole('button', { name: 'Fold the sidebar' }))

  expect(screen.getByRole('complementary')).toHaveAttribute('data-folded')
  await userEvent.click(screen.getByRole('button', { name: 'api' }))
  expect(onOpen).toHaveBeenCalledWith({ projectId: 'api' })
  await userEvent.click(screen.getByRole('button', { name: 'Unfold the sidebar' }))
  expect(screen.getByRole('complementary')).not.toHaveAttribute('data-folded')
})

it('sidebar_folds: the smallest window folds it, a wide one opens it', () => {
  const resize = fakeWindow(960)
  renderSidebar()
  expect(screen.getByRole('complementary')).toHaveAttribute('data-folded')

  resize(1280)

  expect(screen.getByRole('complementary')).not.toHaveAttribute('data-folded')
})

it('shows Home and Kit only when no project is known', () => {
  renderSidebar()

  const rows = within(screen.getByRole('navigation')).getAllByRole('button')

  expect(rows.map((row) => row.textContent)).toEqual(['Home', 'Kit'])
})

it('marks the row of the open place', () => {
  renderSidebar({ projects: [project('api'), project('shop')], place: { projectId: 'shop' } })

  expect(screen.getByRole('button', { current: 'page' })).toHaveAccessibleName('shop')
})

it('shows on the row of a project the agent that is editing it', () => {
  renderSidebar({ projects: [project('api', { editingAgent: 'Claude Code' })] })

  expect(screen.getByRole('button', { name: 'api, Claude Code is editing' })).toBeInTheDocument()
})

it('gives the full name of a long project on hover', () => {
  const name = 'a-very-long-project-name-that-does-not-fit-in-the-sidebar'
  renderSidebar({ projects: [project('long', { name })] })

  expect(screen.getByTitle(name)).toBeInTheDocument()
})
