import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Button } from 'react-aria-components'

/** Width of the revealed button, in px. */
const ACTION_WIDTH = 88
/** Movement before a press becomes a swipe or a scroll, in px. */
const SLOP = 8
/** Past this share of the row's width, letting go removes the row without pressing the button. */
const FULL_SWIPE = 0.6

type SwipeToRemoveProps = {
  children: ReactNode
  /** Text of the revealed button, also what screen readers announce. */
  label: string
  onRemove: () => void
  /** Makes the row a button too: a tap (not a swipe), Enter or Space calls it. */
  onPress?: () => void
}

type Gesture = { x: number; y: number; from: number; axis: 'x' | 'y' | null }

/**
 * Row that slides left, like in iOS lists, to reveal a remove button behind it.
 * Swiped far enough, it removes itself on release. The button stays in the tab order
 * and in the accessibility tree: focusing it (keyboard, screen reader) slides the row open.
 * With `onPress`, a tap on the row presses it; a tap that only closes an open row doesn't.
 */
export default function SwipeToRemove({ children, label, onRemove, onPress }: SwipeToRemoveProps) {
  const row = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  /** The last gesture was a swipe, or a tap closing the row: the click that follows is not a press. */
  const skipClick = useRef(false)

  function onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    skipClick.current = false
    gesture.current = { x: e.clientX, y: e.clientY, from: offset, axis: null }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (g.axis === null) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return
      g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (g.axis === 'y') return // A scroll: leave it to the list.
      e.currentTarget.setPointerCapture(e.pointerId)
      setDragging(true)
    }
    if (g.axis !== 'x') return
    const width = row.current?.offsetWidth ?? 0
    setOffset(Math.min(0, Math.max(-width, g.from + dx)))
  }

  function onPointerEnd() {
    const g = gesture.current
    gesture.current = null
    setDragging(false)
    if (!g) return
    // A tap on an open row closes it, as on iOS.
    if (g.axis === null) {
      if (offset !== 0) {
        setOffset(0)
        skipClick.current = true
      }
      return
    }
    skipClick.current = true
    if (g.axis !== 'x') return
    const width = row.current?.offsetWidth ?? 0
    if (-offset > width * FULL_SWIPE) onRemove()
    else setOffset(-offset > ACTION_WIDTH / 2 ? -ACTION_WIDTH : 0)
  }

  // A click, not the pointer events: screen readers and keyboards send clicks too.
  function onClick() {
    if (skipClick.current) skipClick.current = false
    else onPress?.()
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
    e.preventDefault() // Space would scroll the page.
    onPress?.()
  }

  return (
    <div ref={row} className="relative w-full overflow-hidden">
      <Button
        onPress={onRemove}
        onFocus={() => setOffset(-ACTION_WIDTH)}
        onBlur={() => setOffset(0)}
        // Grows with a full swipe, so the red fills what the row uncovers.
        style={{ width: Math.max(ACTION_WIDTH, -offset) }}
        className="absolute inset-y-0 right-0 flex items-center justify-end bg-alert px-4 text-sm font-semibold text-paper outline-none data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-4 data-[focus-visible]:outline-paper"
      >
        <span className="w-14 text-center">{label}</span>
      </Button>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        // Fired when the browser takes over to scroll vertically.
        onPointerCancel={onPointerEnd}
        {...(onPress && { role: 'button', tabIndex: 0, onClick, onKeyDown })}
        style={{ transform: `translateX(${offset}px)` }}
        className={[
          'relative touch-pan-y bg-paper',
          dragging ? '' : 'transition-transform duration-200 motion-reduce:transition-none',
          onPress ? 'cursor-pointer outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent' : '',
        ].join(' ')}
      >
        {children}
      </div>
    </div>
  )
}
