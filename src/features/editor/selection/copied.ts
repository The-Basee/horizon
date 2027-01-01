import type { Copied, CopiedAsset, Diagram, ItemId, Mark, Operation } from '@/ipc'
import { moved } from '../draw/edit'

/** How far a drawing is from the one it was copied from, so that both are seen. */
const BESIDE = { x: 24, y: 24 }
const refOf = (id: ItemId) => `copy-${id}`

/** What another program receives of it: the names, one per line. */
export const textOf = ({ components }: Copied) =>
  components.map(({ name }) => name).join('\n') || 'Drawing'

/** What is chosen. `null` when there is nothing to copy. */
export function copyOf(
  diagram: Diagram,
  selection: ItemId[],
  marks: Mark[],
  images: CopiedAsset[],
): Copied | null {
  const components = (diagram.components ?? []).filter(({ id }) => selection.includes(id))
  if (components.length === 0 && marks.length === 0) return null

  const has = (id: ItemId) => components.some((item) => item.id === id)
  return {
    horizon: 1,
    groups: [],
    components,
    // only those between two copied items
    connections: (diagram.connections ?? []).filter(({ from, to }) => has(from) && has(to)),
    marks,
    assets: images.filter(({ id }) => components.some(({ icon }) => icon === id)),
  }
}

/** One batch, without a place: the layout finds one. What an older version copied loses its groups. */
export function pasteOperations({ components, connections }: Copied): Operation[] {
  const has = (id: ItemId) => components.some((item) => item.id === id)
  return [
    ...components.map(
      ({ id, group: _, pin: __, ...rest }): Operation => ({
        op: 'add_component',
        ref: refOf(id),
        ...rest,
      }),
    ),
    ...connections
      .filter(({ from, to }) => has(from) && has(to))
      .map(
        ({ id: _, from, to, ...rest }): Operation => ({
          op: 'connect',
          from: refOf(from),
          to: refOf(to),
          ...rest,
        }),
      ),
  ]
}

/** The new items. */
export const pastedItems = ({ components }: Copied, created: Record<string, ItemId>): ItemId[] =>
  components.flatMap(({ id }) => created[refOf(id)] ?? [])

/** The drawings with new ids. An arrow holds on to the copies, and lets go of what was not copied. */
export function pasteMarks({ marks }: Copied, created: Record<string, ItemId>): Mark[] {
  const ids = new Map(marks.map(({ id }) => [id, crypto.randomUUID() as string]))
  return marks.map((mark) => {
    const { shape, ...rest } = moved(mark, BESIDE)
    const id = ids.get(mark.id) ?? mark.id
    if (mark.shape.type !== 'arrow' || shape.type !== 'arrow') return { ...rest, shape, id }
    const onCopy = (end: typeof mark.shape.from) => {
      const to = end && (ids.get(end.id) ?? created[refOf(end.id)])
      return end && to ? { ...end, id: to } : null
    }
    return {
      ...rest,
      id,
      shape: { ...shape, from: onCopy(mark.shape.from), to: onCopy(mark.shape.to) },
    }
  })
}
