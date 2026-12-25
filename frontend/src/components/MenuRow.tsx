import { ChevronRight, type LucideIcon } from 'lucide-react'
import { Button as AriaButton } from 'react-aria-components'
import { Link } from 'react-router'

type MenuRowProps = {
  icon: LucideIcon
  label: string
  tone?: 'default' | 'danger'
} & (
  | { to: string; state?: unknown; onPress?: never; isDisabled?: never }
  | { to?: never; state?: never; onPress?: () => void; isDisabled?: boolean }
)

const rowClass = '-mx-1 flex w-full items-center gap-3 rounded-sm px-1 py-1 text-left outline-none transition duration-150'

/** Settings row: icon, label, then a chevron when it opens a page (nothing for an action). */
export default function MenuRow({ icon: Icon, label, tone = 'default', to, state, onPress, isDisabled }: MenuRowProps) {
  const danger = tone === 'danger'
  const inner = (
    <>
      <Icon aria-hidden className={`size-5 shrink-0 ${danger ? 'text-alert' : 'text-ink-2'}`} />
      <span className={`flex-1 ${danger ? 'text-alert' : ''}`}>{label}</span>
      {to && <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-2" />}
    </>
  )

  if (to) {
    return (
      <Link
        to={to}
        state={state}
        className={`${rowClass} focus-visible:outline-2 focus-visible:outline-accent active:opacity-70`}
      >
        {inner}
      </Link>
    )
  }
  return (
    <AriaButton
      onPress={onPress}
      isDisabled={isDisabled}
      className={`${rowClass} data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent data-[pressed]:opacity-70 data-[disabled]:opacity-50`}
    >
      {inner}
    </AriaButton>
  )
}
