import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Shows the element given the returned `ref` full screen: with the Fullscreen API where the browser
 * has it (Android, iPad, desktop), else (iPhone) `full` alone is set and the element is styled to
 * fill the app's window. Escape, or the system's back gesture, leaves it too.
 */
export function useFullscreen<T extends HTMLElement>(): {
  ref: RefObject<T | null>
  full: boolean
  enter: () => void
  exit: () => void
} {
  const ref = useRef<T>(null)
  /** Full screen through the API: the browser can end it on its own, so it's read from its event. */
  const [native, setNative] = useState(false)
  /** Without the API: only CSS. */
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const element = ref.current
    const onChange = () => setNative(element !== null && document.fullscreenElement === element)
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      // Unmounted while full screen: the browser would stay full screen on an empty element.
      if (element !== null && document.fullscreenElement === element) void document.exitFullscreen()
    }
  }, [])

  // The API's own full screen already leaves on Escape.
  useEffect(() => {
    if (!fallback) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFallback(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fallback])

  const enter = useCallback(() => {
    const element = ref.current
    if (!element) return
    if (document.fullscreenEnabled && typeof element.requestFullscreen === 'function') {
      element.requestFullscreen().catch(() => setFallback(true))
    } else setFallback(true)
  }, [])

  const exit = useCallback(() => {
    setFallback(false)
    if (document.fullscreenElement !== null && document.fullscreenElement === ref.current) void document.exitFullscreen()
  }, [])

  return { ref, full: native || fallback, enter, exit }
}
