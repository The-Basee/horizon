/** Whether a key belongs to what has the focus: a text field, a list, a menu or a dialog. A shortcut then does nothing. */
export function takesKeys(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(
      'input, textarea, [contenteditable], [role=combobox], [role=listbox], [role=menu], [role=dialog]',
    ) !== null
  )
}
