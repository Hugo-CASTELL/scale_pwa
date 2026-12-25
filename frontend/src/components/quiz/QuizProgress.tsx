import { ProgressBar } from 'react-aria-components'

type QuizProgressProps = {
  /** Questions reached so far, counting the current one. */
  value: number
  total: number
  label: string
}

/** Plum bar filling a rounded `bg-field` track, as the user moves through the quiz. */
export default function QuizProgress({ value, total, label }: QuizProgressProps) {
  return (
    <ProgressBar value={value} minValue={0} maxValue={total} aria-label={label} className="min-w-0 flex-1">
      {({ percentage }) => (
        <div className="h-3 overflow-hidden rounded-full bg-field">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
            style={{ width: `${percentage ?? 0}%` }}
          />
        </div>
      )}
    </ProgressBar>
  )
}
