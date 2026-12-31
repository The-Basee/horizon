import {
  Circle,
  Diamond,
  Hand,
  type LucideIcon,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pencil,
  Square,
  Type,
} from 'lucide-react'
import type { Tool } from './tool-store'

/** In the order of the bar. The names and the keys are in the table of the shortcuts. */
export const TOOLS: { tool: Tool; icon: LucideIcon }[] = [
  { tool: 'hand', icon: Hand },
  { tool: 'select', icon: MousePointer2 },
  { tool: 'rectangle', icon: Square },
  { tool: 'diamond', icon: Diamond },
  { tool: 'ellipse', icon: Circle },
  { tool: 'arrow', icon: MoveUpRight },
  { tool: 'line', icon: Minus },
  { tool: 'pencil', icon: Pencil },
  { tool: 'text', icon: Type },
]
