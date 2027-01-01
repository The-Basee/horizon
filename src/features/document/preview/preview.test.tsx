import { mockIPC } from '@tauri-apps/api/mocks'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { lineUp } from '@/test/fake-layout'
import { Preview } from './preview'

const show = (text: string) =>
  render(<Preview text={text} live={null} onShow={() => {}} />).container
let opened: unknown[]

beforeEach(() => {
  opened = []
  mockIPC((command, args) => {
    if (command === 'open_link') opened.push(args)
    return null
  })
})

it('preview_blocks_script: HTML in the document is left out', () => {
  const page = show(
    '# Title\n\n<script>window.isHacked = true</script>\n\n<img src="https://a.com/x.png" onerror="window.isHacked = true">\n\nA <b onclick="alert(1)">word</b>\n\n<iframe src="https://a.com"></iframe>',
  )

  expect(page.querySelector('script, img, iframe, b')).toBeNull()
  expect(page.innerHTML).not.toMatch(/onerror|onclick|a\.com/)
  expect(window).not.toHaveProperty('isHacked')
  expect(screen.getByRole('heading', { name: 'Title' })).toBeVisible()
})

it('preview_blocks_remote_image: says the address and loads nothing', () => {
  const page = show(
    '![Logo](https://a.com/x.png) ![File](file:///etc/passwd) ![Page](data:text/html,a) ![Other](horizon/other.png)',
  )

  expect(page.querySelector('img, image, [src], [style*=url]')).toBeNull()
  expect(screen.getByText('https://a.com/x.png')).toBeVisible()
  expect(screen.getAllByText('Not loaded')).toHaveLength(4)
})

it('shows a picture that is in the text', () => {
  show('![Dot](data:image/png;base64,AAAA)')

  expect(screen.getByRole('img', { name: 'Dot' })).toHaveAttribute(
    'src',
    'data:image/png;base64,AAAA',
  )
})

it('javascript_link_refused: only web and mail addresses can be pressed', () => {
  const page = show(
    '[a](javascript:alert(1)) [b](JaVaScRiPt:alert(1)) [c](file:///etc/passwd) [d](data:text/html,x) [e](other.md) [f](#part)',
  )

  expect(page.querySelector('a, button, [href], [role=link]')).toBeNull()
  expect(page).toHaveTextContent('a b c d e f')
})

it('shows the address of a link before it opens it', async () => {
  const page = show('[our bank](https://not-our-bank.com/login) and [mail](mailto:me@a.com)')
  expect(page.querySelector('a')).toBeNull()

  await userEvent.tab()
  expect(screen.getByRole('link', { name: 'our bank' })).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  await userEvent.keyboard('{Escape}')
  expect(screen.getByRole('link', { name: 'our bank' })).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  expect(screen.getByRole('dialog')).toHaveTextContent('https://not-our-bank.com/login')
  expect(opened).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Open' }))

  expect(opened).toEqual([{ address: 'https://not-our-bank.com/login' }])
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('shows the diagram as it is now', () => {
  const text = '![Architecture](horizon/diagram.svg)'
  const live = (name: string) => {
    const diagram = { components: [{ id: 'a', name }] }
    return { diagram, geometry: lineUp(diagram, 1) }
  }
  const { rerender } = render(<Preview text={text} live={live('API')} onShow={() => {}} />)
  expect(screen.getByRole('img', { name: 'Architecture' })).toHaveTextContent('API')

  rerender(<Preview text={text} live={live('Gateway')} onShow={() => {}} />)
  expect(screen.getByRole('img', { name: 'Architecture' })).toHaveTextContent('Gateway')

  rerender(<Preview text={text} live={null} onShow={() => {}} />)
  expect(screen.getByText('No picture of the diagram yet')).toBeVisible()
})

it('shows tables and checklists, and Mermaid as code', () => {
  const page = show('| a |\n| --- |\n| b |\n\n- [x] done\n\n```mermaid\nflowchart LR\n```')

  expect(screen.getByRole('cell', { name: 'b' })).toBeVisible()
  expect(screen.getByRole('checkbox')).toBeChecked()
  expect(page.querySelector('pre > code')).toHaveTextContent('flowchart LR')
})

it('gives each paragraph its own direction', () => {
  const page = show('واجهة\n\nAPI\n\n- a')

  expect(page.querySelectorAll('p[dir=auto], li[dir=auto]')).toHaveLength(3)
})
