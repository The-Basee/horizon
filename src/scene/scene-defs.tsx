import { Fade } from './fade.tsx'
import type { Theme } from './theme.ts'

interface SceneDefsProps {
  theme: Theme
  idPrefix: string
}

/** What the cards share. `idPrefix` keeps two pictures on one page apart. */
export function SceneDefs({ theme, idPrefix }: SceneDefsProps) {
  return (
    <defs>
      <Fade
        id={`${idPrefix}-sheen`}
        from={theme.nodeSheen}
        to={{ ...theme.nodeSheen, opacity: 0 }}
      />
      <Fade id={`${idPrefix}-well`} from={theme.iconWellTop} to={theme.iconWellBottom} />
      <filter id={`${idPrefix}-shadow`} x="-0.2" y="-0.8" width="1.4" height="2.6">
        <feGaussianBlur stdDeviation="8" />
      </filter>
    </defs>
  )
}
