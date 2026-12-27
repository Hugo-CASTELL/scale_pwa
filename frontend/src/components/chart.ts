// What the two weight charts share: the gridlines of the y axis and the width to draw at.
import { useEffect, useRef, useState } from 'react'

/** Clean steps for the y axis, in kg. */
const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]

/** Gridlines every `step` kg, from a round number under `min` to one over `max`, about 4 of them. */
export function yTicks(min: number, max: number): number[] {
  const step = STEPS.find((step) => (max - min) / step <= 4) ?? STEPS.at(-1)!
  const first = Math.floor(min / step) * step
  const last = Math.ceil(max / step) * step
  const ticks: number[] = []
  // Rounded: 0.1 steps add up to 72.30000000001.
  for (let tick = first; tick <= last + step / 2; tick += step) ticks.push(Math.round(tick * 10) / 10)
  return ticks
}

/** Keeps the latest width of an element: the charts are drawn in pixels. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(320)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}
