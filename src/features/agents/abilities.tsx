import { Download, FolderOpen, Image, Search, Spline } from 'lucide-react'

const ABILITIES = [
  { icon: FolderOpen, name: 'Open your projects', hint: 'Reads the diagram and arch.md' },
  { icon: Search, name: 'Search the kit', hint: 'Finds the right icon for each component' },
  { icon: Spline, name: 'Draw and edit', hint: 'You see each change, and can undo it' },
  { icon: Image, name: 'Check its work', hint: 'Looks at the picture before it finishes' },
  { icon: Download, name: 'Export', hint: 'Saves a PNG, SVG or PDF' },
]

/** What an agent can do in Horizon. */
export function Abilities() {
  return (
    <section aria-labelledby="abilities" className="rounded-[14px] border p-6 min-[1152px]:mt-1">
      <h2 id="abilities" className="font-semibold text-base">
        What your agent can do
      </h2>
      <ul className="mt-5 flex flex-col gap-5">
        {ABILITIES.map(({ icon: Icon, name, hint }) => (
          <li key={name} className="flex items-center gap-3.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary">
              <Icon aria-hidden className="size-[17px] text-muted-foreground" />
            </span>
            <span className="min-w-0">
              <span className="block font-medium">{name}</span>
              <span className="block text-muted-foreground">{hint}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
