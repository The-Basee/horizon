import { isMac } from './platform'
import { takesKeys } from './takes-keys'

type Shortcut = {
  /** What it does, as the help and the hints say it. */
  label: string
  group: 'Edit' | 'Tools' | 'Selection' | 'View' | 'App'
  /** `Mod` is Cmd on macOS and Ctrl elsewhere. The first one is the one that is shown. */
  keys: string[]
  /** How several keys are shown together. */
  shown?: string
  /** Only then: another shortcut can have the same keys at another time. */
  when?: 'a shape is selected' | 'the Kit is open'
}

const arrows = (before = '') =>
  ['Left', 'Right', 'Up', 'Down'].map((side) => `${before}Arrow${side}`)

/** Every shortcut outside a text: for the code, the hints, "Search or run" and the help. */
export const SHORTCUTS = {
  undo: { label: 'Undo', group: 'Edit', keys: ['Mod+Z'] },
  redo: {
    label: 'Redo',
    group: 'Edit',
    keys: isMac ? ['Mod+Shift+Z'] : ['Mod+Shift+Z', 'Mod+Y'],
  },
  copy: { label: 'Copy', group: 'Edit', keys: ['Mod+C'] },
  cut: { label: 'Cut', group: 'Edit', keys: ['Mod+X'] },
  paste: { label: 'Paste', group: 'Edit', keys: ['Mod+V'] },
  duplicate: { label: 'Duplicate', group: 'Edit', keys: ['Mod+D'] },
  delete: { label: 'Delete', group: 'Edit', keys: ['Delete', 'Backspace'] },
  pin: { label: 'Pin or unpin', group: 'Edit', keys: ['Shift+P'] },
  larger: { label: 'Make the logo larger', group: 'Edit', keys: ['>'] },
  smaller: { label: 'Make the logo smaller', group: 'Edit', keys: ['<'] },
  tidyUp: { label: 'Tidy up', group: 'Edit', keys: ['Shift+T'] },

  add: { label: 'Add a component', group: 'Tools', keys: ['A', '/'] },
  quickEntry: { label: 'Write a connection', group: 'Tools', keys: ['Q'] },
  select: { label: 'Select', group: 'Tools', keys: ['V', '1'] },
  hand: { label: 'Move the board', group: 'Tools', keys: ['H'] },
  rectangle: { label: 'Rectangle', group: 'Tools', keys: ['S', '2'] },
  diamond: { label: 'Diamond', group: 'Tools', keys: ['D', '3'] },
  ellipse: { label: 'Circle', group: 'Tools', keys: ['O', '4'] },
  arrow: { label: 'Arrow', group: 'Tools', keys: ['R', 'C', '5'] },
  line: { label: 'Line', group: 'Tools', keys: ['L', '6'] },
  pencil: { label: 'Draw', group: 'Tools', keys: ['P', '7'] },
  text: { label: 'Text', group: 'Tools', keys: ['T', '8'] },

  selectAll: { label: 'Select all', group: 'Selection', keys: ['Mod+A'] },
  nearest: {
    label: 'Select the nearest item',
    group: 'Selection',
    keys: arrows('Alt+'),
    shown: 'Alt arrows',
  },
  move: { label: 'Move the selection', group: 'Selection', keys: arrows(), shown: 'Arrows' },
  turn: {
    label: 'Turn the selected shape',
    group: 'Selection',
    keys: ['Shift+ArrowLeft', 'Shift+ArrowRight'],
    shown: 'Shift ← →',
    when: 'a shape is selected',
  },

  fit: { label: 'Fit to screen', group: 'View', keys: ['Shift+1'] },
  realSize: { label: 'Zoom to 100%', group: 'View', keys: ['Shift+0', 'Mod+0'] },
  zoomIn: { label: 'Zoom in', group: 'View', keys: ['+', '=', 'Mod++', 'Mod+='] },
  zoomOut: { label: 'Zoom out', group: 'View', keys: ['-', 'Mod+-'] },
  pan: { label: 'Move the view', group: 'View', keys: arrows('Shift+'), shown: 'Shift arrows' },
  details: { label: 'Show or hide the details', group: 'View', keys: ['I'] },
  document: { label: 'View: Document', group: 'View', keys: ['Mod+1'] },
  both: { label: 'View: Both', group: 'View', keys: ['Mod+2'] },
  canvas: { label: 'View: Canvas', group: 'View', keys: ['Mod+3'] },

  commands: { label: 'Search or run', group: 'App', keys: ['Mod+K'] },
  kit: { label: 'Kit', group: 'App', keys: ['K'] },
  searchKit: {
    label: 'Search the kit',
    group: 'App',
    keys: ['/'],
    when: 'the Kit is open',
  },
  copyImage: { label: 'Copy as image', group: 'App', keys: ['Mod+Shift+C'] },
  help: { label: 'Keyboard shortcuts', group: 'App', keys: ['?'] },
} satisfies Record<string, Shortcut>

export type ShortcutId = keyof typeof SHORTCUTS

/** The same shortcuts, when any of them will do. */
export const ALL: Record<ShortcutId, Shortcut> = SHORTCUTS

/** `Mod+Shift+Z` in its parts. The key itself can be "+". */
function partsOf(keys: string) {
  const [before = ''] = keys.match(/^((Mod|Alt|Shift)\+)*/) ?? []
  const has = (name: string) => before.includes(name)
  const key = keys.slice(before.length)
  return { key, isMod: has('Mod'), isAlt: has('Alt'), isShift: has('Shift') }
}

type Pressed = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>

function isPressed(event: Pressed, keys: string): boolean {
  const { key, isMod, isAlt, isShift } = partsOf(keys)
  const { metaKey, ctrlKey, altKey, shiftKey, code } = event
  const [mod, other] = isMac ? [metaKey, ctrlKey] : [ctrlKey, metaKey]
  if (mod !== isMod || other || altKey !== isAlt) return false
  // these characters need Shift on some keyboards and not on others
  if (/^[^A-Z\d]$/.test(key)) return event.key === key
  if (shiftKey !== isShift) return false
  // the key and not its character, which changes from one keyboard to another
  if (/^\d$/.test(key)) return code === `Digit${key}` || event.key === key
  if (key.length > 1) return event.key === key
  // a keyboard with other letters, such as Arabic, has the place of the key only
  return /^[a-z]$/i.test(event.key) ? event.key.toUpperCase() === key : code === `Key${key}`
}

export function isShortcut(event: Pressed, id: ShortcutId): boolean {
  return SHORTCUTS[id].keys.some((keys) => isPressed(event, keys))
}

/** The same, unless the key already did something or belongs to what has the focus, such as a text field. */
export function asksFor(event: KeyboardEvent, id: ShortcutId): boolean {
  return !event.defaultPrevented && !takesKeys(event.target) && isShortcut(event, id)
}

const SIGNS: Record<string, string> = { Mod: '⌘', Shift: '⇧', Alt: '⌥' }

/** `⌘⇧Z` on macOS, `Ctrl Shift Z` elsewhere. */
export function keysOf(id: ShortcutId): string {
  const { keys, shown }: Shortcut = SHORTCUTS[id]
  const { key, isMod, isAlt, isShift } = partsOf(keys[0] ?? '')
  const names = [isMod ? 'Mod' : '', isAlt ? 'Alt' : '', isShift ? 'Shift' : ''].filter(Boolean)
  if (shown) return isMac ? shown.replace(/Shift|Alt/, (name) => SIGNS[name] ?? name) : shown
  return isMac
    ? [...names.map((name) => SIGNS[name]), key].join('')
    : [...names.map((name) => (name === 'Mod' ? 'Ctrl' : name)), key].join(' ')
}

/** A hint of a button: `Details (I)`. */
export const withKeys = (label: string, id: ShortcutId) => `${label} (${keysOf(id)})`
