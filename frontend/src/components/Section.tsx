import { useId, type ReactNode } from 'react'
import Dot from './Dot'

type SectionProps = {
  title?: string
  /**
   * Puts the content in a padded `bg-field` card, with a divider between its items. Off for
   * content that has its own frame, like a chart.
   */
  card?: boolean
  children: ReactNode
}

/** A titled block of a page: the title, then its content, in a card or not. */
export default function Section({ title, card = true, children }: SectionProps) {
  const headingId = useId()
  return (
    <section aria-labelledby={title ? headingId : undefined}>
      {title && (
        <h2 id={headingId} className="mb-2 font-display text-xl font-semibold tracking-[-0.03em]">
          {title}
          <Dot />
        </h2>
      )}
      <div
        className={
          card
            ? 'flex flex-col gap-4 rounded-2xl bg-field p-4 *:not-last:border-b *:not-last:border-line *:not-last:pb-4'
            : 'flex flex-col gap-4'
        }
      >
        {children}
      </div>
    </section>
  )
}
