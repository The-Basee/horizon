import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { WindowButtons } from './window-buttons'

const appWindow = vi.hoisted(() => ({
  close: vi.fn(),
  minimize: vi.fn(),
  toggleMaximize: vi.fn(),
}))
vi.mock('@/ipc', () => ({ getCurrentWindow: () => appWindow }))

it('minimises, maximises and closes the window', async () => {
  render(<WindowButtons />)

  for (const [name, action] of [
    ['Minimise', appWindow.minimize],
    ['Maximise', appWindow.toggleMaximize],
    ['Close', appWindow.close],
  ] as const) {
    await userEvent.click(screen.getByRole('button', { name }))
    expect(action).toHaveBeenCalledOnce()
  }
})
