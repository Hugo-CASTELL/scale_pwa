import { useEffect, useRef } from 'react'
import { BarcodeDetector } from 'barcode-detector/ponyfill'

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
    let stream: MediaStream
    let timer: number

    ;(async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      video.current!.srcObject = stream
      await video.current!.play()
      timer = window.setInterval(async () => {
        const [hit] = await detector.detect(video.current!)
        if (hit) onCode(hit.rawValue)
      }, 250)
    })()

    return () => {
      clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())   // turns the camera off
    }
  }, [onCode])

  return (
    <div className="relative w-full overflow-hidden rounded-2xl">
      <video ref={video} playsInline muted className="block w-full" />
      {/* Aiming frame: its huge shadow dims everything around it, clipped by the parent. */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 aspect-2/1 w-4/5 -translate-1/2 rounded-xl border-2 border-white shadow-[0_0_0_100vmax_rgb(0_0_0/0.5)]"
      />
    </div>
  )
}