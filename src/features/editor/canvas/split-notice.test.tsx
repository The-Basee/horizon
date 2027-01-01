import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { SplitNotice } from './split-notice'

it('proposes to split a diagram of more than 100 components', () => {
  const { rerender } = render(<SplitNotice count={100} onClose={() => {}} />)
  expect(screen.queryByText(/Split them/)).not.toBeInTheDocument()

  rerender(<SplitNotice count={101} onClose={() => {}} />)
  expect(screen.getByText(/^101 components .* Split them into several projects\.$/)).toBeVisible()
})

it('stays closed while the diagram grows', async () => {
  const onClose = vi.fn()
  const { rerender } = render(<SplitNotice count={500} onClose={onClose} />)

  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  rerender(<SplitNotice count={501} onClose={onClose} />)

  expect(onClose).toHaveBeenCalledOnce()
  expect(screen.queryByText(/Split them/)).not.toBeInTheDocument()
})
