import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Plus } from 'lucide-react'
import { expect, it, vi } from 'vitest'
import { AppIcon } from './app-icon'
import { DiagramComponent } from './diagram-component'
import { IconButton } from './icon-button'
import { LogoLockup } from './logo-lockup'
import { SearchField } from './search-field'
import { ViewSwitch } from './view-switch'

it('switches the view with the arrow keys, and never leaves none selected', async () => {
  const onSelect = vi.fn()
  render(<ViewSwitch selected="Both" onSelect={onSelect} />)
  await userEvent.tab()
  expect(screen.getByRole('radio', { name: 'Both' })).toHaveFocus()

  await userEvent.keyboard('{Enter}{ArrowRight}{Enter}')

  expect(onSelect.mock.calls).toEqual([['Canvas']])
})

it('names an icon button and says when it is on', () => {
  render(<IconButton icon={Plus} label="Add" isActive />)

  expect(screen.getByRole('button', { name: 'Add', pressed: true })).toBeInTheDocument()
})

it('names the search field and takes what is typed', async () => {
  render(<SearchField label="Search the kit" shortcut="/" />)

  await userEvent.type(screen.getByRole('searchbox', { name: 'Search the kit' }), 'redis')

  expect(screen.getByRole('searchbox')).toHaveValue('redis')
})

it('shows the name, the subtitle and the state of a component', () => {
  const { container } = render(
    <DiagramComponent name="PostgreSQL" subtitle="Main" icon={<svg />} state="agent" />,
  )

  expect(screen.getByText('PostgreSQL')).toBeInTheDocument()
  expect(screen.getByText('Main')).toBeInTheDocument()
  expect(container.firstChild).toHaveAttribute('data-state', 'agent')
})

it('ships the logo in the app, never from an address', () => {
  const { container } = render(
    <>
      <LogoLockup />
      <AppIcon />
    </>,
  )

  expect(screen.getByRole('img', { name: 'Horizon' })).toBeInTheDocument()
  for (const { src } of container.querySelectorAll('img')) {
    expect(src.startsWith('data:') || src.startsWith(location.origin)).toBe(true)
  }
})
