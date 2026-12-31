import { isMac } from './platform'

/** How React Flow turns a pinch into a zoom: the wheel that doubles the size. It counts 10 times more on macOS. */
const WHEEL_FOR_DOUBLE = isMac ? 50 : 500

/** The gestures of Safari, which no standard and no type of the DOM has. On Linux, `pinch.rs` sends them. */
type GestureEvent = UIEvent & { scale: number; clientX: number; clientY: number }

/** Stops the zoom of the web page: only the canvas has one, and it reads the same events. Returns what allows it again. */
export function keepAppSize(): () => void {
  let scale = 1
  const handleWheel = (event: WheelEvent) => {
    // a pinch on a touchpad arrives as a wheel with Ctrl
    if (event.ctrlKey || event.metaKey) event.preventDefault()
  }
  const handleKeyDown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && ['+', '=', '-', '_', '0'].includes(event.key)) {
      event.preventDefault()
    }
  }
  const handleGesture = (event: Event) => {
    event.preventDefault()
    const gesture = event as GestureEvent
    if (event.type === 'gesturechange') {
      // the window sends no wheel for a pinch: the canvas receives the one it expects
      const { clientX, clientY } = gesture
      const deltaY = -Math.log2(gesture.scale / scale) * WHEEL_FOR_DOUBLE
      const wheel = { deltaY, clientX, clientY, ctrlKey: true, bubbles: true, cancelable: true }
      event.target?.dispatchEvent(new WheelEvent('wheel', wheel))
    }
    scale = gesture.scale
  }

  const stop = new AbortController()
  const options = { capture: true, passive: false, signal: stop.signal }
  window.addEventListener('wheel', handleWheel, options)
  window.addEventListener('keydown', handleKeyDown, options)
  window.addEventListener('gesturestart', handleGesture, options)
  window.addEventListener('gesturechange', handleGesture, options)
  return () => stop.abort()
}
