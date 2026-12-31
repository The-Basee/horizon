import { expect, it } from 'vitest'
import type { Diagram } from '@/ipc'
import { suggestLabels } from './suggest-labels'

const DIAGRAM: Diagram = {
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'API' },
    { id: 'store', name: 'Orders', icon: 'postgresql' },
    { id: 'jobs', name: 'Jobs', icon: 'rabbitmq' },
  ],
  connections: [
    { id: 'page', from: 'web', to: 'api' },
    { id: 'read', from: 'api', to: 'store' },
    { id: 'send', from: 'api', to: 'jobs' },
    { id: 'tell', from: 'web', to: 'api', kind: 'async' },
  ],
}

it.each([
  ['page', 'HTTPS'],
  ['read', 'SQL'],
  ['send', 'events'],
  ['tell', 'events'],
])('suggests for %s first %s', (id, label) => {
  const labels = suggestLabels(DIAGRAM, id)

  expect(labels[0]).toBe(label)
  expect(labels.toSorted()).toEqual(['HTTPS', 'REST', 'SQL', 'WebSocket', 'events', 'gRPC'])
})
