/** Whether a key belongs to what has the focus: a text field, a menu or a dialog. A shortcut then does nothing. */
export function takesKeys(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('input, textarea, [contenteditable], [role=menu], [role=dialog]') !== null
  )
}
