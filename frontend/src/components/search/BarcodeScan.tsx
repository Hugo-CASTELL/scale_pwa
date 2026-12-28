import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { lookupBarcode, type FoodSource, type FoundFood } from '../../lib/foodSearch'
import { useBarcodeDetector } from '../../lib/useBarcodeDetector'
import type { Food } from '../../lib/openFoodFacts'
import { useFullscreen } from '../../lib/useFullscreen'
import { useOnline } from '../../lib/useOnline'
import { Button } from '../Buttons'
import FoodInfo from './FoodInfo'
import LabelReader from './LabelReader'
import ModeToggle from './ModeToggle'
import Viewfinder, { StatusLine } from './Viewfinder'

/** Barcode: scan and look the product up. Label: read its nutrition label with the AI. */
type Mode = 'barcode' | 'label'

type Step =
  | { kind: 'scanning' }
  | { kind: 'lookingUp'; code: string }
  | ({ kind: 'found'; code: string } & FoundFood)
  | { kind: 'notFound'; code: string }
  | { kind: 'failed'; code: string }

type BarcodeScanProps = {
  onSelect: (food: Food) => void
  selectedCodes: ReadonlySet<string>
  /** False while the sheet is collapsed: the camera is then off. */
  active: boolean
}

/** Open Food Facts' license (ODbL) asks for its name wherever its data is shown. */
const SOURCE_NAMES: Record<Exclude<FoodSource, 'scale'>, string> = {
  usda: 'USDA FoodData Central',
  openFoodFacts: 'Open Food Facts',
}

function FoundCard({ food, source }: FoundFood) {
  const { t } = useTranslation()
  return (
    <div className="flex w-full flex-col gap-2 rounded-2xl border border-line p-3">
      <FoodInfo food={food} />
      <p className="text-xs text-ink-2">
        {t('search.scan.source', { source: source === 'scale' ? t('search.scan.scaleDatabase') : SOURCE_NAMES[source] })}
      </p>
    </div>
  )
}

function statusText(t: TFunction, step: Step): string {
  switch (step.kind) {
    case 'scanning':
      return ''
    case 'lookingUp':
      return t('search.scan.lookingUp', { code: step.code })
    case 'notFound':
      return t('search.scan.notFound', { code: step.code })
    case 'failed':
      return t('search.scan.failed')
    case 'found':
      return t('search.per100g')
  }
}

/** Aiming frame over the camera, in Barcode mode: its huge shadow dims everything around it, clipped by the box. */
function Crosshair() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-1/2 aspect-2/1 w-4/5 -translate-1/2 rounded-2xl border-2 border-white shadow-[0_0_0_100vmax_rgb(0_0_0/0.5)]"
    />
  )
}

type BarcodeViewProps = {
  /** The tab's camera, once it plays: barcodes are read from it. */
  video: HTMLVideoElement | null
  selectedCodes: ReadonlySet<string>
  onSelect: (food: Food) => void
  /** Nothing has this barcode: read the product's label instead, keeping its code. */
  onReadLabel: (code: string) => void
}

/**
 * Scans a barcode, looks it up in the Scale database, Open Food Facts and the USDA, and shows
 * the product. Nothing is added until the user presses Add: a misread barcode can't add a wrong food.
 */
function BarcodeView({ video, selectedCodes, onSelect, onReadLabel }: BarcodeViewProps) {
  const { t } = useTranslation()
  const online = useOnline()
  const [step, setStep] = useState<Step>({ kind: 'scanning' })

  const lookupCode = step.kind === 'lookingUp' ? step.code : null
  useEffect(() => {
    if (lookupCode === null) return
    const controller = new AbortController()
    lookupBarcode(lookupCode, controller.signal).then(
      (found) => setStep(found ? { kind: 'found', code: lookupCode, ...found } : { kind: 'notFound', code: lookupCode }),
      () => {
        if (!controller.signal.aborted) setStep({ kind: 'failed', code: lookupCode })
      },
    )
    return () => controller.abort()
  }, [lookupCode])

  const scanAgain = () => setStep({ kind: 'scanning' })
  // Offline, a barcode couldn't be looked up: it isn't read until the connection is back.
  useBarcodeDetector(video, (code) => setStep({ kind: 'lookingUp', code }), step.kind !== 'scanning' || !online)

  // A product already found stays: it can still be added offline.
  if (!online && step.kind !== 'found') {
    return <p className="text-center text-sm text-ink-2">{t('search.scan.offline')}</p>
  }

  return (
    <>
      <StatusLine text={statusText(t, step)} />

      {step.kind === 'found' && <FoundCard food={step.food} source={step.source} />}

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
          {step.kind === 'notFound' && (
            <Button className="w-full" onPress={() => onReadLabel(step.code)}>
              {t('search.scan.readLabel')}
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
    </>
  )
}

/**
 * The barcode tab: scans a product, or reads its nutrition label when no database has it.
 * "Read the label" on a barcode nobody knows switches to Label and keeps the code. One camera
 * for both modes, so switching doesn't restart it; the toggle stays above it, in one place.
 */
export default function BarcodeScan({ onSelect, selectedCodes, active }: BarcodeScanProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>('barcode')
  /** The barcode the label is read for: null when Label was chosen by hand. */
  const [labelCode, setLabelCode] = useState<string | null>(null)
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  /** Over the camera's picture, where Label draws its buttons. */
  const [cameraSlot, setCameraSlot] = useState<HTMLDivElement | null>(null)
  /** Label's form takes the camera's place; the camera stays on underneath. */
  const [cameraHidden, setCameraHidden] = useState(false)
  // Label's full-screen button, like Snap's: the box with the camera and its buttons fills the screen.
  const fullscreen = useFullscreen<HTMLDivElement>()
  const { exit: exitFullscreen } = fullscreen

  // Leaving the tab or Label, or opening the form, leaves full screen.
  useEffect(() => {
    if (!active || mode !== 'label' || cameraHidden) exitFullscreen()
  }, [active, mode, cameraHidden, exitFullscreen])

  function changeMode(next: Mode) {
    setLabelCode(null)
    setMode(next)
  }

  return (
    <div className="flex w-full flex-col items-center gap-4 py-2">
      <ModeToggle
        label={t('search.scan.modeLabel')}
        options={[
          { id: 'barcode', label: t('search.scan.modes.barcode') },
          { id: 'label', label: t('search.scan.modes.label') },
        ]}
        value={mode}
        onChange={changeMode}
      />

      <div
        ref={fullscreen.ref}
        className={`overflow-hidden bg-black ${fullscreen.full ? 'fixed inset-0 z-50' : 'relative w-full rounded-3xl'} ${cameraHidden ? 'hidden' : ''}`}
      >
        {/* Off while the sheet is collapsed. */}
        {active && (
          <Viewfinder
            onVideo={setVideo}
            full={fullscreen.full}
            messages={{ denied: t('search.scan.cameraDenied'), unavailable: t('search.scan.cameraUnavailable') }}
          />
        )}
        {mode === 'barcode' && video && <Crosshair />}
        <div ref={setCameraSlot} className="contents" />
      </div>

      {mode === 'barcode' ? (
        <BarcodeView
          video={video}
          selectedCodes={selectedCodes}
          onSelect={onSelect}
          onReadLabel={(code) => {
            setLabelCode(code)
            setMode('label')
          }}
        />
      ) : (
        // Keyed by the barcode: a new product starts afresh, without the last one's photos.
        <LabelReader
          key={labelCode ?? 'none'}
          code={labelCode}
          video={video}
          cameraSlot={cameraSlot}
          fullscreen={fullscreen}
          onCameraHiddenChange={setCameraHidden}
          onAdd={onSelect}
        />
      )}
    </div>
  )
}
