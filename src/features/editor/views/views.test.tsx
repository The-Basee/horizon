import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { isMac } from '@/lib/platform'
import { useProjectStore } from '@/stores/project-store'
import { fakeLayout } from '@/test/fake-layout'
import { documentText, fakeProjects } from '@/test/fake-projects'
import { EditorPage } from '..'
import { useShownStore } from '../shown-store'

beforeEach(async () => {
  fakeLayout()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener() {}, removeListener() {} }))
  documentText.text = '# Architecture'
  fakeProjects('Shop')
  await useProjectStore.getState().load()
})

function open() {
  const [project] = useProjectStore.getState().projects
  return render(<EditorPage projectId={project?.id ?? ''} isNew={false} onLeave={() => {}} />)
}

const document = () => screen.queryByRole('region', { name: 'Document' })
const separator = () => screen.queryByRole('separator', { name: 'Width of the document' })
const canvas = () => screen.queryByRole('application', { name: 'Diagram' })
/** With a French keyboard, where the digits need Shift. */
const press = (digit: '1' | '2' | '3', target: Element = window.document.body) => {
  const keys = { key: { 1: '&', 2: 'é', 3: '"' }[digit], code: `Digit${digit}` }
  fireEvent.keyDown(target, isMac ? { ...keys, metaKey: true } : { ...keys, ctrlKey: true })
}

it('shows the diagram, the document, or both', async () => {
  open()
  await waitFor(() => expect(canvas()).toBeVisible())
  expect(document()).toBeNull()

  await userEvent.click(screen.getByRole('radio', { name: 'Both' }))
  await waitFor(() => expect(document()).toBeVisible())
  expect(canvas()).toBeVisible()
  expect(screen.queryByRole('complementary', { name: 'Details' })).toBeNull()

  await userEvent.click(screen.getByRole('radio', { name: 'Document' }))
  expect(canvas()).toBeNull()
  expect(separator()).toBeNull()
  expect(document()).toBeVisible()
})

it('changes the view with the keyboard, also while typing', async () => {
  open()

  press('1')
  await waitFor(() => expect(document()).toBeVisible())
  expect(canvas()).toBeNull()
  await userEvent.click(await screen.findByRole('radio', { name: 'Edit' }))
  press('2', screen.getByRole('textbox', { name: 'arch.md' }))
  await waitFor(() => expect(separator()).toBeVisible())
  press('3')

  await waitFor(() => expect(document()).toBeNull())
  // and not on the page, where the keyboard starts from the top again
  expect(window.document.body).not.toHaveFocus()
})

it('remembers_view: the view and the place of the separator are there again', async () => {
  const { unmount } = open()
  press('2')
  await waitFor(() => expect(separator()).toHaveAttribute('aria-valuenow', '28'))
  fireEvent.keyDown(separator() as Element, { key: 'ArrowRight' })
  await waitFor(() => expect(separator()).toHaveAttribute('aria-valuenow', '30'))

  unmount()
  // as after a new start: only what Rust has is left
  useProjectStore.setState({ projects: [] })
  await useProjectStore.getState().load()
  open()

  await waitFor(() => expect(separator()).toHaveAttribute('aria-valuenow', '30'))
})

it('keeps a view that is chosen while the list of the projects is on its way', async () => {
  open()
  const list = useProjectStore.getState().load()
  press('2')
  await list

  expect(separator()).toBeVisible()
})

it('keeps the separator in its limits, and puts it in the middle', async () => {
  open()
  press('2')
  await waitFor(() => expect(separator()).toBeVisible())
  const line = separator() as Element

  fireEvent.keyDown(line, { key: 'Home' })
  fireEvent.keyDown(line, { key: 'ArrowLeft' })
  expect(line).toHaveAttribute('aria-valuenow', '25')
  fireEvent.keyDown(line, { key: 'End' })
  fireEvent.keyDown(line, { key: 'ArrowRight' })
  expect(line).toHaveAttribute('aria-valuenow', '75')
  fireEvent.doubleClick(line)

  expect(line).toHaveAttribute('aria-valuenow', '50')
})

it('follows the mouse, and remembers where it stays', async () => {
  open()
  press('2')
  await waitFor(() => expect(separator()).toBeVisible())
  const line = separator() as HTMLElement
  line.setPointerCapture = () => {}
  line.hasPointerCapture = () => true
  const row = line.parentElement as HTMLElement
  row.getBoundingClientRect = () => new DOMRect(100, 0, 1000, 500)

  fireEvent.pointerDown(line, { pointerId: 1 })
  fireEvent.pointerMove(line, { pointerId: 1, clientX: 500 })
  expect(line).toHaveAttribute('aria-valuenow', '40')
  fireEvent.pointerMove(line, { pointerId: 1, clientX: 1050 })
  fireEvent.lostPointerCapture(line, { pointerId: 1 })

  expect(line).toHaveAttribute('aria-valuenow', '75')
  expect(useProjectStore.getState().projects[0]?.document_width).toBe(75)
})

it('does not start a tool of the canvas while typing', async () => {
  open()
  press('2')
  await userEvent.click(await screen.findByRole('radio', { name: 'Edit' }))
  const text = screen.getByRole('textbox', { name: 'arch.md' })

  for (const key of ['a', 'i', 'k']) fireEvent.keyDown(text, { key })

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(screen.queryByRole('complementary', { name: 'Details' })).toBeNull()
})

it('goes from a link of the document to its component on the canvas, and back', async () => {
  const { document: text } = window
  documentText.text = 'The [REST API](#c-api) answers.'
  open()
  press('1')
  await userEvent.click(await screen.findByRole('link', { name: 'REST API' }))

  // the canvas was not shown
  await waitFor(() => expect(canvas()).toBeVisible())
  await waitFor(() => expect(useShownStore.getState().selection).toEqual(['api']))
  expect(useShownStore.getState().wantedItem).toBeNull()

  press('3')
  await waitFor(() => expect(document()).toBeNull())
  // still selected
  await userEvent.click(screen.getByRole('button', { name: /details/i }))
  await userEvent.click(await screen.findByRole('button', { name: 'Show in document' }))
  const link = await screen.findByRole('link', { name: 'REST API' })
  await waitFor(() => expect(link).toHaveFocus())
  expect(text.activeElement).toBe(link)
})
