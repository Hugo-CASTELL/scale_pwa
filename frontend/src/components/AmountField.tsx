import TextInput from './TextInput'

/** Up to 5 digits, then 1 decimal. */
const DECIMAL_PATTERN = /^\d{0,5}([.,]\d?)?$/
/** Up to 5 digits. */
const INTEGER_PATTERN = /^\d{0,5}$/

type AmountFieldProps = {
  label: string
  unit: string
  value: string
  onChange?: (value: string) => void
  /** Shown instead of `value`, read-only. */
  computed?: number
  /** Whole numbers only. */
  integer?: boolean
  isDisabled?: boolean
}

/** A number with its unit inside the field, on the right. */
export default function AmountField({ label, unit, value, onChange, computed, integer = false, isDisabled }: AmountFieldProps) {
  const readOnly = computed !== undefined
  const pattern = integer ? INTEGER_PATTERN : DECIMAL_PATTERN

  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-ink-2">
      {label}
      <span className="relative">
        <TextInput
          className={`pr-10! ${readOnly ? 'text-ink-2' : ''}`}
          inputMode={integer ? 'numeric' : 'decimal'}
          enterKeyHint="done"
          autoComplete="off"
          placeholder="0"
          readOnly={readOnly}
          disabled={isDisabled}
          value={readOnly ? String(Math.round(computed)) : value}
          onChange={(e) => {
            if (pattern.test(e.target.value)) onChange?.(e.target.value)
          }}
        />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
          {unit}
        </span>
      </span>
    </label>
  )
}
