import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'

const theme = EditorView.theme(
  {
    '&': { height: '100%', color: 'var(--text-secondary)', backgroundColor: 'transparent' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: 'inherit', lineHeight: 'inherit' },
    '.cm-content': {
      maxWidth: '48rem',
      margin: '0 auto',
      padding: '12px 28px 40vh',
      caretColor: 'var(--foreground)',
    },
    '.cm-line': { padding: '0' },
  },
  { dark: true },
)

const marks = HighlightStyle.define([
  { tag: tags.heading, color: 'var(--foreground)', fontWeight: '600' },
  { tag: tags.strong, color: 'var(--foreground)', fontWeight: '600' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.link, color: 'var(--foreground)' },
  { tag: tags.monospace, fontFamily: 'var(--font-mono)', color: 'var(--foreground)' },
  // the signs of Markdown stay readable, behind the words
  {
    tag: [
      tags.processingInstruction,
      tags.contentSeparator,
      tags.url,
      tags.labelName,
      tags.comment,
    ],
    color: 'var(--text-tertiary)',
  },
])

/** The colours of the text and of the signs of Markdown. */
export const look = [theme, syntaxHighlighting(marks)]
