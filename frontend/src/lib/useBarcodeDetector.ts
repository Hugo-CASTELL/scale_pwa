import { useEffect, useRef } from 'react'
import { BarcodeDetector } from 'barcode-detector/ponyfill'

const DETECT_EVERY_MS = 250

/**
 * Reads barcodes from a playing `video` (the camera) until it is null or the component unmounts.
 * `onCode` is called once per barcode: again only after it has left the camera's view.
 * `paused` keeps the camera as it is but stops reading.
 */
export function useBarcodeDetector(video: HTMLVideoElement | null, onCode: (code: string) => void, paused = false): void {
  // Read from the detection loop, so that new props don't restart it.
  const onCodeRef = useRef(onCode)
  const pausedRef = useRef(paused)
  useEffect(() => {
    onCodeRef.current = onCode
    pausedRef.current = paused
  })

  useEffect(() => {
    if (!video) return
    const element = video
    const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
    let stopped = false
    let detecting = false
    let lastCode: string | undefined

    async function detect() {
      // Slow phones: never run two detections at once.
      if (detecting || pausedRef.current || element.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return
      detecting = true
      try {
        const [hit] = await detector.detect(element)
        if (!hit) lastCode = undefined // Gone from view: it can be reported again.
        else if (hit.rawValue !== lastCode && !stopped && !pausedRef.current) {
          lastCode = hit.rawValue
          onCodeRef.current(hit.rawValue)
        }
      } catch (error) {
        console.warn('[scanner] detection failed', error)
      } finally {
        detecting = false
      }
    }

    const timer = window.setInterval(detect, DETECT_EVERY_MS)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [video])
}
