import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Food } from '../../lib/openFoodFacts'
import { parseDecimal } from '../../lib/parseDecimal'
import { createQuickAdd, kcalFromMacros } from '../../lib/quickAdd'
import { Button } from '../Buttons'
import TextInput from '../TextInput'

/** Up to 5 digits, then 1 decimal. */
const AMOUNT_PATTERN = /^\d{0,5}([.,]\d?)?$/

type AmountFieldProps = {
  label: string
  unit: string
  value: string
  onChange?: (value: string) => void
  /** Shown instead of `value`, read-only. */
  computed?: number
}

function AmountField({ label, unit, value, onChange, computed }: AmountFieldProps) {
  const readOnly = computed !== undefined

  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-ink-2">
      {label}
      <span className="relative">
        <TextInput
          className={`pr-10! ${readOnly ? 'text-ink-2' : ''}`}
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="0"
          readOnly={readOnly}
          value={readOnly ? String(Math.round(computed)) : value}
          onChange={(e) => {
            if (AMOUNT_PATTERN.test(e.target.value)) onChange?.(e.target.value)
          }}
        />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
          {unit}
        </span>
      </span>
    </label>
  )
}

type QuickAddProps = {
  onAdd: (food: Food) => void
}

/**
 * Calories typed by hand, or macros from which they are calculated. Added as a "Quick add" entry.
 * As soon as a macro is filled in, the calories follow the macros.
 */
export default function QuickAdd({ onAdd }: QuickAddProps) {
  const { t } = useTranslation()
  const [kcalText, setKcalText] = useState('')
  const [macroText, setMacroText] = useState({ protein: '', carbs: '', fat: '' })

  const macros = {
    protein: parseDecimal(macroText.protein) ?? 0,
    carbs: parseDecimal(macroText.carbs) ?? 0,
    fat: parseDecimal(macroText.fat) ?? 0,
  }
  const usesMacros = Object.values(macroText).some((text) => text.trim() !== '')
  const kcal = usesMacros ? kcalFromMacros(macros) : (parseDecimal(kcalText) ?? 0)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (kcal <= 0) return
    onAdd(createQuickAdd(t('search.quickAdd.name'), { kcal, ...macros }))
    setKcalText('')
    setMacroText({ protein: '', carbs: '', fat: '' })
  }

  const macroField = (key: keyof typeof macroText) => (
    <AmountField
      label={t(`search.quickAdd.${key}`)}
      unit={t('search.g')}
      value={macroText[key]}
      onChange={(value) => setMacroText((m) => ({ ...m, [key]: value }))}
    />
  )

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-4 py-2">
      <AmountField
        label={t('search.quickAdd.kcal')}
        unit={t('search.kcalUnit')}
        value={kcalText}
        onChange={setKcalText}
        computed={usesMacros ? kcal : undefined}
      />
      <p className="text-xs text-ink-2">
        {usesMacros ? t('search.quickAdd.fromMacros') : t('search.quickAdd.orMacros')}
      </p>
      <div className="flex gap-2">
        {macroField('protein')}
        {macroField('carbs')}
        {macroField('fat')}
      </div>
      <Button type="submit" className="w-full" isDisabled={kcal <= 0}>
        {t('search.quickAdd.add')}
      </Button>
    </form>
  )
}
