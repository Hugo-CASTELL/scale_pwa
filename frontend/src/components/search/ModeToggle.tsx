import { ToggleButton, ToggleButtonGroup, type Key } from 'react-aria-components'

type ModeToggleProps<T extends string> = {
  /** What screen readers announce for the group. */
  label: string
  options: readonly { id: T; label: string }[]
  value: T
  onChange: (value: T) => void
  isDisabled?: boolean
}

/**
 * The modes of a search tab (Snap / Describe, Barcode / Label), at its top left, above the camera.
 * Styled like the range picker on Track. One is always selected.
 */
export default function ModeToggle<T extends string>({ label, options, value, onChange, isDisabled }: ModeToggleProps<T>) {
  return (
    <ToggleButtonGroup
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      isDisabled={isDisabled}
      selectedKeys={[value]}
      onSelectionChange={(keys: Set<Key>) => onChange([...keys][0] as T)}
      className="flex self-start rounded-full border border-line p-0.5"
    >
      {options.map((option) => (
        <ToggleButton
          key={option.id}
          id={option.id}
          className={[
            'rounded-full px-3 py-1 text-xs outline-none transition duration-150 data-[selected]:font-semibold',
            'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
            'text-ink-2 data-[hovered]:text-ink data-[selected]:bg-ink data-[selected]:text-paper',
          ].join(' ')}
        >
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
