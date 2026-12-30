import { mockIPC } from '@tauri-apps/api/mocks'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { App } from './app'

it('opens on Home', () => {
  render(<App />)

  expect(screen.getByRole('heading', { name: 'Horizon' })).toBeInTheDocument()
  expect(screen.getByRole('button', { current: 'page' })).toHaveAccessibleName('Home')
})

it('shows the version the core answers', async () => {
  mockIPC((command) => (command === 'app_info' ? { version: '1.2.3' } : undefined))
  render(<App />)

  await userEvent.click(screen.getByRole('button', { name: 'Show version' }))

  expect(await screen.findByText('Version 1.2.3')).toBeInTheDocument()
})

it('goes to a page from the sidebar', async () => {
  render(<App />)

  await userEvent.click(screen.getByRole('button', { name: 'Kit' }))

  expect(screen.getByRole('heading', { name: 'Kit' })).toBeInTheDocument()
})

it('goes to a page from "Search or run"', async () => {
  render(<App />)

  await userEvent.click(screen.getByRole('button', { name: /^Search or run/ }))
  await userEvent.keyboard('kit{Enter}')

  expect(screen.getByRole('heading', { name: 'Kit' })).toBeInTheDocument()
})
