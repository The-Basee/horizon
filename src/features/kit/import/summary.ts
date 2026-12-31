import type { Report } from './import-store'

/** One line about an import. A single refusal says why. */
export function summaryOf({ added, refused, notes }: Report): string {
  const [first] = refused
  const [note] = notes
  const parts = [
    added > 0 ? `${added} added to this project` : null,
    refused.length > 1
      ? `${refused.length} could not be added`
      : first
        ? `${first.name} could not be added: ${first.text}`
        : null,
  ].filter((part) => part !== null)
  if (parts.length > 0) return `${parts.join('. ')}.`
  return note ? `${note.name}: ${note.text}.` : 'There is no image here.'
}
