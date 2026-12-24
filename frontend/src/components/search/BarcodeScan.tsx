import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { lookupBarcode } from '../../lib/foodSearch'
import type { Food } from '../../lib/openFoodFacts'
import { useOnline } from '../../lib/useOnline'
import { Button } from '../Buttons'
import FoodInfo from './FoodInfo'
import { Scanner } from './Scanner'

type Step =
  | { kind: 'scanning' }
  | { kind: 'lookingUp'; code: string }
  | { kind: 'found'; code: string; food: Food }
  | { kind: 'notFound'; code: string }
  | { kind: 'failed'; code: string }

type BarcodeScanProps = {
  onSelect: (food: Food) => void
  selectedCodes: ReadonlySet<string>
  /** False while the sheet is collapsed: the camera is then off. */
  active: boolean
}

/**
 * Scans a barcode, looks it up in Open Food Facts and the USDA, and shows the product.
 * Nothing is added until the user presses Add: a misread barcode can't add a wrong food.
 */
export default function BarcodeScan({ onSelect, selectedCodes, active }: BarcodeScanProps) {
  const { t } = useTranslation()
  const online = useOnline()
  const [step, setStep] = useState<Step>({ kind: 'scanning' })

  const lookupCode = step.kind === 'lookingUp' ? step.code : null
  useEffect(() => {
    if (lookupCode === null) return
    const controller = new AbortController()
    lookupBarcode(lookupCode, controller.signal).then(
      (food) => setStep(food ? { kind: 'found', code: lookupCode, food } : { kind: 'notFound', code: lookupCode }),
      () => {
        if (!controller.signal.aborted) setStep({ kind: 'failed', code: lookupCode })
      },
    )
    return () => controller.abort()
  }, [lookupCode])

  const scanAgain = () => setStep({ kind: 'scanning' })

  if (!online && step.kind !== 'found') {
    return <p className="m-auto text-center text-sm text-ink-2">{t('search.scan.offline')}</p>
  }

  return (
    <div className="flex w-full flex-col items-center gap-4 py-2">
      {active && (
        <Scanner paused={step.kind !== 'scanning'} onCode={(code) => setStep({ kind: 'lookingUp', code })} />
      )}

      <p role="status" className="text-center text-sm text-ink-2 empty:hidden">
        {step.kind === 'scanning' && t('search.scan.hint')}
        {step.kind === 'lookingUp' && t('search.scan.lookingUp', { code: step.code })}
        {step.kind === 'notFound' && t('search.scan.notFound', { code: step.code })}
        {step.kind === 'failed' && t('search.scan.failed')}
        {step.kind === 'found' && t('search.per100g')}
      </p>

      {step.kind === 'found' && (
        <div className="flex w-full flex-col gap-2 rounded-2xl border border-line p-3">
          <FoodInfo food={step.food} />
          {/* Open Food Facts' license (ODbL) asks for its name wherever its data is shown. */}
          <p className="text-xs text-ink-2">
            {t('search.scan.source', {
              source: step.food.code.startsWith('usda:') ? 'USDA FoodData Central' : 'Open Food Facts',
            })}
          </p>
        </div>
      )}

      {step.kind !== 'scanning' && step.kind !== 'lookingUp' && (
        <div className="flex w-full flex-col gap-2">
          {step.kind === 'found' && (
            <Button
              className="w-full"
              isDisabled={selectedCodes.has(step.food.code)}
              onPress={() => {
                onSelect(step.food)
                scanAgain()
              }}
            >
              {selectedCodes.has(step.food.code) ? t('search.added') : t('search.scan.add')}
            </Button>
          )}
          {step.kind === 'failed' && (
            <Button className="w-full" onPress={() => setStep({ kind: 'lookingUp', code: step.code })}>
              {t('search.scan.tryAgain')}
            </Button>
          )}
          <Button variant="secondary" className="py-2" onPress={scanAgain}>
            {t('search.scan.scanAgain')}
          </Button>
        </div>
      )}
    </div>
  )
}
