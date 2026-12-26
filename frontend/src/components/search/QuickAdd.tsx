import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { kcalFromGrams } from '@scale/shared'
import type { Food } from '../../lib/openFoodFacts'
import { parseDecimal } from '../../lib/parseDecimal'
import { createQuickAdd } from '../../lib/quickAdd'
import AmountField from '../AmountField'
import { Button } from '../Buttons'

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
  const kcal = usesMacros ? kcalFromGrams(macros) : (parseDecimal(kcalText) ?? 0)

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
