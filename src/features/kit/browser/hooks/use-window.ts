import { type RefObject, useLayoutEffect, useState } from 'react'

/** Less than a row: the list is drawn again only when the scroll shows other rows. */
const STEP = 50

/** What a list that scrolls shows now, and how wide its content is. */
export function useWindow(list: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [top, setTop] = useState(0)

  useLayoutEffect(() => {
    const element = list.current
    if (!element) return
    const measure = () => {
      const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(element)
      const padding =
        (Number.parseFloat(paddingInlineStart) || 0) + (Number.parseFloat(paddingInlineEnd) || 0)
      setSize({ width: element.clientWidth - padding, height: element.clientHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [list])

  const handleScroll = () => setTop(Math.floor((list.current?.scrollTop ?? 0) / STEP) * STEP)
  return { ...size, top, handleScroll }
}
