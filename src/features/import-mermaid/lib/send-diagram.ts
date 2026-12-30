import { commands, type Diagram, type Operation } from '@/ipc'

/** The most operations of one batch, in the core. */
const MOST = 500

/** Adds everything to a saved diagram, or nothing. */
export async function sendDiagram(diagramId: string, diagram: Diagram): Promise<void> {
  const operations = operationsOf(diagram)
  // a `ref` is known in its own batch only
  const ids = new Map<string, string>()
  let done = 0
  try {
    for (let start = 0; start < operations.length; start += MOST) {
      const batch = operations.slice(start, start + MOST).map((operation) => known(operation, ids))
      const { created } = await commands.applyBatch(diagramId, batch, null)
      for (const [ref, id] of Object.entries(created)) ids.set(ref, id)
      done += 1
    }
  } catch (error) {
    for (; done > 0; done -= 1) await commands.undo(diagramId)
    throw error
  }
}

/** Each group is before what it holds, and each item before its connections. */
function operationsOf({ groups, components, connections }: Diagram): Operation[] {
  return [
    ...(groups ?? []).map(
      ({ id, name, group, direction }): Operation => ({
        op: 'add_group',
        ref: id,
        name,
        group,
        direction,
      }),
    ),
    ...(components ?? []).map(
      ({ id, name, subtitle, icon, group }): Operation => ({
        op: 'add_component',
        ref: id,
        name,
        subtitle,
        icon,
        group,
      }),
    ),
    ...(connections ?? []).map(
      ({ from, to, kind, label }): Operation => ({ op: 'connect', from, to, kind, label }),
    ),
  ]
}

function known(operation: Operation, ids: Map<string, string>): Operation {
  const idOf = (ref: string) => ids.get(ref) ?? ref
  if (operation.op === 'connect') {
    return { ...operation, from: idOf(operation.from), to: idOf(operation.to) }
  }
  if ((operation.op === 'add_group' || operation.op === 'add_component') && operation.group) {
    return { ...operation, group: idOf(operation.group) }
  }
  return operation
}
