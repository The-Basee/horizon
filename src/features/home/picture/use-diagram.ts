import { type RefObject, useEffect, useState } from 'react'
import { commands, type Diagram, type ProjectSummary } from '@/ipc'
import { loadIcons } from '@/stores/asset-store'

/** The diagram of a project, read again after each change. With a `ref`, it is read when that element is near the screen. */
export function useDiagram(project: ProjectSummary, ref?: RefObject<Element | null>) {
  const [diagram, setDiagram] = useState<Diagram | null>(null)
  const { diagram_id, updated_at } = project

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new date means that the diagram changed
  useEffect(() => {
    let isStopped = false
    const read = () =>
      commands.getDiagram(diagram_id).then(
        (view) => {
          if (isStopped) return
          setDiagram(view.diagram)
          void loadIcons(view.diagram)
        },
        // the name and the date are enough to find the project
        () => {},
      )
    if (!ref?.current) {
      void read()
      return () => {
        isStopped = true
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        void read()
      },
      { rootMargin: '200px' },
    )
    observer.observe(ref.current)
    return () => {
      isStopped = true
      observer.disconnect()
    }
  }, [diagram_id, updated_at, ref])

  return diagram
}
