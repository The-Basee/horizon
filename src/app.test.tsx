import { mockIPC } from '@tauri-apps/api/mocks'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { App } from './app'

it('shows the placeholder page', () => {
  render(<App />)

  expect(screen.getByRole('heading', { name: 'Horizon' })).toBeInTheDocument()
})

it('shows the version the core answers', async () => {
  mockIPC((command) => (command === 'app_info' ? { version: '1.2.3' } : undefined))
  render(<App />)

  await userEvent.click(screen.getByRole('button', { name: 'Show version' }))

  expect(await screen.findByText('Version 1.2.3')).toBeInTheDocument()
})
