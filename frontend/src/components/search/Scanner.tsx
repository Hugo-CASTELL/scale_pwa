import { useEffect, useRef } from 'react'
import { BarcodeDetector } from 'barcode-detector/ponyfill'
import { useTranslation } from 'react-i18next'
import { useCamera } from '../../lib/useCamera'

const DETECT_EVERY_MS = 250

type ScannerProps = {
  /** Called once per barcode: again only after it has left the camera's view. */
  onCode: (code: string) => void
  /** Keeps the camera on but stops reading barcodes. */
  paused?: boolean
}

/** The camera with an aiming frame. Turns the camera on when mounted, off when unmounted. */
export function Scanner({ onCode, paused = false }: ScannerProps) {
  const { t } = useTranslation()

  // Read from the detection loop, so that new props don't restart the camera.
  const onCodeRef = useRef(onCode)
  const pausedRef = useRef(paused)
  useEffect(() => {
    onCodeRef.current = onCode
    pausedRef.current = paused
  })

  const { video, ready, error: cameraError } = useCamera()

  useEffect(() => {
    if (!ready) return
    const element = video.current!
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
  }, [ready, video])

  if (cameraError) {
    return (
      <p role="alert" className="text-center text-sm text-ink-2">
        {t(cameraError === 'denied' ? 'search.scan.cameraDenied' : 'search.scan.cameraUnavailable')}
      </p>
    )
  }

  return (
    <div className="relative w-full overflow-hidden rounded-3xl bg-black">
      <video ref={video} playsInline muted aria-label={t('search.scan.camera')} className="block max-h-[35svh] w-full object-cover" />
      {/* Aiming frame: its huge shadow dims everything around it, clipped by the parent. */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 aspect-2/1 w-4/5 -translate-1/2 rounded-2xl border-2 border-white shadow-[0_0_0_100vmax_rgb(0_0_0/0.5)]"
      />
    </div>
  )
}
