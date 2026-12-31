type Node = { type: string; tagName?: string; properties?: object; children?: unknown[] }

const BLOCKS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'th', 'td'])

function mark(node: Node) {
  if (node.tagName && BLOCKS.has(node.tagName)) {
    node.properties = { ...node.properties, dir: 'auto' }
  }
  for (const child of node.children ?? []) mark(child as Node)
}

/** Gives each paragraph the direction of its own text. */
export const directions = () => mark
