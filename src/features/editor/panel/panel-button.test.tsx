import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { PanelButton } from './panel-button'

it('opens and closes the details with its key, but not while a text is typed', async () => {
  const handleToggle = vi.fn()
  render(
    <>
      <PanelButton isOpen onToggle={handleToggle} />
      <input aria-label="Name" />
    </>,
  )
  expect(screen.getByRole('button', { name: 'Details (I)', pressed: true })).toBeInTheDocument()

  await userEvent.keyboard('i')
  expect(handleToggle).toHaveBeenCalledTimes(1)
  await userEvent.type(screen.getByRole('textbox'), 'ici')
  expect(handleToggle).toHaveBeenCalledTimes(1)
})
