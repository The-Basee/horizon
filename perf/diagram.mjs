// A diagram of any size: copies of the densest benchmark side by side, as the operations that an agent would send.
import dense from '../benchmarks/l5-dense.json' with { type: 'json' }

/** `items` has the groups and the components, `connections` what joins them. Each item is known by its `ref`. */
export function operationsFor(count) {
  const items = []
  const connections = []
  for (let copy = 0; copy * dense.components.length < count; copy++) {
    const ref = (id) => id && `c${copy}-${id.slice(0, 8)}`
    const components = dense.components.slice(0, count - copy * dense.components.length)
    const kept = new Set([...dense.groups, ...components].map(({ id }) => id))
    const add = (op, { id, group, ...item }) => items.push({ op, ref: ref(id), group: ref(group), ...item })
    // a group is there before what it holds
    const addGroups = (parent) => {
      for (const group of dense.groups.filter((it) => it.group === parent)) {
        add('add_group', group)
        addGroups(group.id)
      }
    }
    addGroups(undefined)
    for (const component of components) add('add_component', component)
    for (const { id, from, to, ...connection } of dense.connections)
      if (kept.has(from) && kept.has(to)) connections.push({ op: 'connect', from: ref(from), to: ref(to), ...connection })
  }
  return { items, connections }
}
