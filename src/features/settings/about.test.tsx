import { mockIPC } from '@tauri-apps/api/mocks'
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { About } from './about'

it('shows the version and the licences of what others wrote', async () => {
  mockIPC((command) => (command === 'app_info' ? { version: '0.1.0' } : null))
  render(<About onClose={() => {}} />)

  expect(await screen.findByRole('heading', { name: 'Horizon 0.1.0' })).toBeInTheDocument()
  const text = await screen.findByText(/# What others wrote/)
  // the licence of ELK, the sources of the icons, and a library of each side
  for (const part of ['Eclipse Public License', 'Simple Icons', 'react-dom', 'rusqlite'])
    expect(text).toHaveTextContent(part)
})
