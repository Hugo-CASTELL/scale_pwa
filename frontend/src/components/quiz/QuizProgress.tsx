import { ProgressBar } from 'react-aria-components'

type QuizProgressProps = {
  /** Steps reached so far in the current part, counting the current one. */
  value: number
  total: number
  /**
   * Several quizzes in a row: one segment each. The parts done stay full, so the bar never
   * seems to start over when the next quiz begins.
   */
  part?: number
  parts?: number
  label: string
}

/** Plum bars filling rounded `bg-field` tracks, as the user moves through the quiz. */
export default function QuizProgress({ value, total, part = 0, parts = 1, label }: QuizProgressProps) {
  return (
    // The whole flow, for screen readers: the label says which part and step.
    <ProgressBar value={part + value / total} minValue={0} maxValue={parts} aria-label={label} className="flex min-w-0 flex-1 gap-1.5">
      {Array.from({ length: parts }, (_, i) => {
        const filled = i < part ? 1 : i === part ? value / total : 0
        return (
          <div key={i} className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-field">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
              style={{ width: `${filled * 100}%` }}
            />
          </div>
        )
      })}
    </ProgressBar>
  )
}
