# React

```tsx
interface ProjectRowProps {
  project: Project
  onOpen: (id: string) => void
}

export function ProjectRow({ project, onOpen }: ProjectRowProps) {
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <span>{project.name}</span>
      {project.isOpen ? null : (
        <Button variant="ghost" onClick={() => onOpen(project.id)}>
          Open
        </Button>
      )}
    </li>
  )
}
```

## Components

- A named function with a `<Component>Props` interface; no `React.FC`; one component per file.
- Split a component past roughly 150 lines or three levels of nesting. Never define a component inside another.
- Accept `className` and merge it with `cn`. Prefer composition (`children`, slots) over boolean props.
- Conditional rendering with a ternary, not `&&` (a `0` would render). Keys are stable ids, never indexes (**checked**).
- React 19: `ref` is a prop; no `forwardRef` outside `components/ui`.

## Effects

| Need | Use |
| --- | --- |
| derive a value from props or state | compute it during render |
| react to an action of the person | the event handler |
| reset state when an id changes | `key={id}` |
| follow something outside React (a Tauri event, a DOM API, a timer) | `useEffect` with cleanup, or `useSyncExternalStore` |
| listen to the keys of the whole window in the editor | `useLayoutEffect` with cleanup: after the drawing, the first key could be lost |

Hooks obey the rules of hooks and list every dependency (**checked**).

## Every view has four states

Loading (only when it lasts long enough to be seen), error (what happened and what to do), empty (what to do next), success.
Disable a control while its command runs. A destructive action can be undone or asks first.

Measure before memoising. Related: [ui](ui.md). Skills `vercel-react-best-practices`, `vercel-composition-patterns`; their parts
about servers and Next.js do not apply here.
