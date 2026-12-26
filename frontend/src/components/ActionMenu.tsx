import { Ellipsis, type LucideIcon } from 'lucide-react'
import { Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components'
import { CircleButton } from './Buttons'

export type ActionMenuItem = {
  id: string
  label: string
  icon: LucideIcon
  tone?: 'default' | 'danger'
  onAction: () => void
}

type ActionMenuProps = {
  /** What screen readers announce for the "…" button. */
  label: string
  items: ActionMenuItem[]
  className?: string
}

/** A small "…" button opening a menu: actions that exist without taking the page's space. */
export default function ActionMenu({ label, items, className }: ActionMenuProps) {
  return (
    <MenuTrigger>
      <CircleButton variant="discrete" size="sm" icon={Ellipsis} label={label} className={className} />
      <Popover
        placement="bottom end"
        offset={4}
        className={[
          'min-w-48 rounded-2xl border border-line bg-paper p-1 shadow-xl outline-none',
          'transition duration-150 data-[entering]:scale-95 data-[entering]:opacity-0 data-[exiting]:scale-95 data-[exiting]:opacity-0',
        ].join(' ')}
      >
        <Menu
          className="outline-none"
          onAction={(id) => items.find((item) => item.id === id)?.onAction()}
        >
          {items.map(({ id, label: itemLabel, icon: Icon, tone }) => {
            const danger = tone === 'danger'
            return (
              <MenuItem
                key={id}
                id={id}
                textValue={itemLabel}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm outline-none data-[focused]:bg-field ${danger ? 'text-alert' : ''}`}
              >
                <Icon aria-hidden className={`size-4 shrink-0 ${danger ? 'text-alert' : 'text-ink-2'}`} />
                {itemLabel}
              </MenuItem>
            )
          })}
        </Menu>
      </Popover>
    </MenuTrigger>
  )
}
