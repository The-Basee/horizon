import { Box, Cloud, Globe, Spline, Workflow } from 'lucide-react'
import type { ProjectTileProps } from '@/components/project-tile'

const LOOKS: Pick<ProjectTileProps, 'color' | 'icon'>[] = [
  { color: 'orange', icon: Workflow },
  { color: 'blue', icon: Box },
  { color: 'violet', icon: Spline },
  { color: 'teal', icon: Globe },
  { color: 'gold', icon: Cloud },
]

/** The tile of a project: always the same one, computed from the end of its id, which is random. */
export function projectLook(id: string) {
  const [first] = LOOKS
  return LOOKS[Number.parseInt(id.slice(-6), 16) % LOOKS.length] ?? (first as (typeof LOOKS)[0])
}
