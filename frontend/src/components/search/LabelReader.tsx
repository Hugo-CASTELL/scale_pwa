import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check } from 'lucide-react'
import { Label, Radio, RadioGroup, TextField } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  AI_LABEL_MAX_IMAGES,
  foodInput,
  plausibilityProblems,
  type AiLabelReading,
  type AiQuotaScope,
  type FoodInput,
  type FoodUnit,
  type PlausibilityProblem,
} from '@scale/shared'
import { hasFoodConsent, useMe } from '../../lib/auth'
import type { Food } from '../../lib/openFoodFacts'
import { parseDecimal } from '../../lib/parseDecimal'
import { filesFrom, preparePhotos, usePhotoUrls, type Photo } from '../../lib/photos'
import { UnreadableImageError } from '../../lib/resizeImage'
import { useAiQuota, type ReadQuota } from '../../lib/aiQuota'
import type { AiError } from '../../lib/aiRequest'
import { readLabel, saveFood, scaleFoodToFood, type SaveError } from '../../lib/scaleFoods'
import { useOnline } from '../../lib/useOnline'
import AmountField from '../AmountField'
import { Button } from '../Buttons'
import ConsentDialog from '../ConsentDialog'
import TextInput from '../TextInput'
import ConsentGate from './ConsentGate'
import PhotoThumbnails from './PhotoThumbnails'
import QuotaTag, { QuotaReached } from './QuotaTag'
import { CameraControls, StatusLine } from './Viewfinder'

/** The form's fields as typed: "12." or "0,5" must stay as they are while typing. */
type Draft = {
  name: string
  brand: string
  unit: FoodUnit
  kcal: string
  protein: string
  carbs: string
  fat: string
  isPublic: boolean
}

type Step =
  | { kind: 'capture' }
  | { kind: 'preparing' }
  | { kind: 'reading' }
  | { kind: 'refused'; reason: 'not_label' | 'unreadable' }
  | { kind: 'error'; error: AiError | 'unreadable_photo'; reached?: { scope: AiQuotaScope; at: Date } }
  | { kind: 'form'; draft: Draft }

type Fullscreen = { full: boolean; enter: () => void; exit: () => void }

type LabelReaderProps = {
  /** The barcode scanned before, if any: the food is found by it later. Without one, only private. */
  code: string | null
  /** The barcode tab's camera, once it plays: the photos are taken from it. */
  video: HTMLVideoElement | null
  /** Over the camera's picture: the shutter and gallery buttons are drawn there. */
  cameraSlot: HTMLElement | null
  /** The camera's full screen, owned by the barcode tab with the camera. */
  fullscreen: Fullscreen
  /** The camera is hidden while the form is open, and shown again after. It stays on, though. */
  onCameraHiddenChange: (hidden: boolean) => void
  /** The food was saved: adds it to the foods being logged. */
  onAdd: (food: Food) => void
}

const optionStyle = [
  'flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-field px-3.5 py-2.5',
  'outline-none transition duration-150',
  'data-[hovered]:bg-line/40 data-[disabled]:cursor-default data-[disabled]:opacity-50',
  'data-[selected]:border-accent data-[selected]:bg-accent-soft',
  'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
].join(' ')

/** A value read from the label as text for its field, rounded to one decimal; empty if not printed. */
function toText(value: number | null): string {
  return value === null ? '' : String(Math.round(value * 10) / 10)
}

function toDraft(reading: AiLabelReading): Draft {
  return {
    name: reading.name ?? '',
    brand: reading.brand ?? '',
    unit: reading.unit,
    kcal: toText(reading.kcal),
    protein: toText(reading.protein),
    carbs: toText(reading.carbs),
    fat: toText(reading.fat),
    // Private by default: making a food public is the user's choice.
    isPublic: false,
  }
}

/** The draft as the API takes it, or null while a field is missing or invalid. */
function toInput(draft: Draft, code: string | null): FoodInput | null {
  const parsed = foodInput.safeParse({
    gtin: code ?? undefined,
    name: draft.name,
    brand: draft.brand.trim() || undefined,
    unit: draft.unit,
    kcal: parseDecimal(draft.kcal),
    protein: parseDecimal(draft.protein),
    carbs: parseDecimal(draft.carbs),
    fat: parseDecimal(draft.fat),
    isPublic: draft.isPublic,
  })
  return parsed.success ? parsed.data : null
}

function statusText(t: TFunction, step: Step): string {
  switch (step.kind) {
    case 'capture':
      return ''
    case 'preparing':
      return t('search.ai.reading')
    case 'reading':
      return t('search.label.reading')
    case 'refused':
      return t(step.reason === 'not_label' ? 'search.label.notLabel' : 'search.label.unreadable')
    case 'error':
      return t(`search.label.errors.${step.error}`)
    case 'form':
      return ''
  }
}

type CaptureViewProps = {
  step: Step
  quota: ReadQuota | null
  video: HTMLVideoElement | null
  cameraSlot: HTMLElement | null
  fullscreen: Fullscreen
  /** The photo taken, shown over the camera while it is read, and after a refusal or failure. */
  still: string | null
  /** After a save: the food was kept private because a public one already has this barcode. */
  notice: string | null
  onShoot: (video: HTMLVideoElement) => void
  onGallery: () => void
  onRetry: () => void
  onStartOver: () => void
}

/**
 * Like Snap in the AI tab: a photo from the tab's camera, or 1 or 2 from the gallery (the label,
 * and the front for the name), read as soon as they're taken.
 */
function CaptureView({ step, quota, video, cameraSlot, fullscreen, still, notice, onShoot, onGallery, onRetry, onStartOver }: CaptureViewProps) {
  const { t } = useTranslation()
  const busy = step.kind === 'preparing' || step.kind === 'reading'
  const canShoot = !busy && still === null
  const canRetry =
    step.kind === 'error' && step.error !== 'unreadable_photo' && step.error !== 'unavailable' && step.error !== 'quota_reached'

  return (
    <>
      {/* Drawn over the tab's camera, which stays the same in Barcode and Label. */}
      {cameraSlot &&
        createPortal(
          <>
            {still && <img src={still} alt={t('search.ai.photo', { n: 1 })} className="absolute inset-0 size-full object-cover" />}
            <QuotaTag kind="label" quota={quota} overlay full={fullscreen.full} />
            <CameraControls
              {...fullscreen}
              video={video}
              canShoot={canShoot}
              shutterLabel={t('search.label.shutter')}
              onShoot={onShoot}
              onGallery={onGallery}
            />
          </>,
          cameraSlot,
        )}
      {notice && <p className="rounded-xl bg-field px-3 py-2 text-center text-sm text-ink">{notice}</p>}
      <StatusLine text={statusText(t, step)} />
      <div className="flex w-full flex-col gap-2 empty:hidden">
        {canRetry && (
          <Button className="w-full" onPress={onRetry}>
            {t('search.ai.tryAgain')}
          </Button>
        )}
        {/* The photo covers the camera after a refusal or failure: this brings the camera back. */}
        {still && !busy && (
          <Button variant="secondary" className="py-2" onPress={onStartOver}>
            {t('search.ai.startOver')}
          </Button>
        )}
      </div>
    </>
  )
}

type VisibilityChoiceProps = {
  isPublic: boolean
  onChange: (isPublic: boolean) => void
  /** A public food needs a barcode, to be found by it. */
  canBePublic: boolean
}

/** Keep private (the default) or add to the Scale database, each with what it means. */
function VisibilityChoice({ isPublic, onChange, canBePublic }: VisibilityChoiceProps) {
  const { t } = useTranslation()
  const options = [
    { value: 'private', label: t('search.label.private'), hint: t('search.label.privateHint') },
    {
      value: 'public',
      label: t('search.label.public'),
      hint: canBePublic ? t('search.label.publicHint') : t('search.label.publicNeedsBarcode'),
    },
  ]
  return (
    <RadioGroup
      value={isPublic ? 'public' : 'private'}
      onChange={(value) => onChange(value === 'public')}
      className="flex w-full flex-col gap-2"
    >
      <Label className="text-sm text-ink-2">{t('search.label.visibility')}</Label>
      {options.map((option) => (
        <Radio key={option.value} value={option.value} isDisabled={option.value === 'public' && !canBePublic} className={optionStyle}>
          {({ isSelected }) => (
            <>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{option.label}</span>
                <span className="text-xs text-ink-2">{option.hint}</span>
              </span>
              <span
                aria-hidden
                className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${isSelected ? 'border-accent bg-accent text-paper' : 'border-line'}`}
              >
                {isSelected && <Check className="size-3.5" strokeWidth={3} />}
              </span>
            </>
          )}
        </Radio>
      ))}
    </RadioGroup>
  )
}

type LabelFormProps = {
  draft: Draft
  code: string | null
  photos: Photo[]
  saving: boolean
  saveError: SaveError | null
  onChange: (draft: Draft) => void
  onSave: (input: FoodInput) => void
  onRetake: () => void
}

/** What the AI read, for the user to check and correct before it is saved and added. */
function LabelForm({ draft, code, photos, saving, saveError, onChange, onSave, onRetake }: LabelFormProps) {
  const { t } = useTranslation()
  const input = toInput(draft, code)
  // Checked here too, to say what's wrong before the server refuses it.
  const problems: PlausibilityProblem[] = input?.isPublic ? plausibilityProblems(input) : []
  const shown = saveError?.kind === 'implausible' ? saveError.problems : problems
  const set = <K extends keyof Draft>(key: K) => (value: Draft[K]) => onChange({ ...draft, [key]: value })
  const unitLabel = t(draft.unit === 'ml' ? 'search.label.ml' : 'search.g')

  const amount = (key: 'protein' | 'carbs' | 'fat') => (
    <AmountField label={t(`search.quickAdd.${key}`)} unit={t('search.g')} value={draft[key]} onChange={set(key)} isDisabled={saving} />
  )

  return (
    <>
      <PhotoThumbnails photos={photos} />
      <p className="self-start text-sm font-semibold text-ink">{t('search.label.check')}</p>
      <TextField value={draft.name} onChange={set('name')} isDisabled={saving} className="flex w-full flex-col gap-1">
        <Label className="text-sm text-ink-2">{t('search.label.name')}</Label>
        <TextInput />
      </TextField>
      <TextField value={draft.brand} onChange={set('brand')} isDisabled={saving} className="flex w-full flex-col gap-1">
        <Label className="text-sm text-ink-2">{t('search.label.brand')}</Label>
        <TextInput />
      </TextField>
      <RadioGroup
        orientation="horizontal"
        value={draft.unit}
        onChange={(value) => set('unit')(value as FoodUnit)}
        isDisabled={saving}
        className="flex w-full items-center gap-2"
      >
        <Label className="flex-1 text-sm text-ink-2">{t('search.label.per')}</Label>
        <Radio value="g" className={`${optionStyle} px-3! py-1!`}>
          {t('search.label.per100g')}
        </Radio>
        <Radio value="ml" className={`${optionStyle} px-3! py-1!`}>
          {t('search.label.per100ml')}
        </Radio>
      </RadioGroup>
      <AmountField label={t('search.quickAdd.kcal')} unit={t('search.kcalUnit')} value={draft.kcal} onChange={set('kcal')} isDisabled={saving} />
      <div className="flex w-full gap-2">
        {amount('protein')}
        {amount('carbs')}
        {amount('fat')}
      </div>
      <p className="self-start text-xs text-ink-2">{t('search.label.perUnit', { unit: unitLabel })}</p>
      <VisibilityChoice isPublic={draft.isPublic} onChange={set('isPublic')} canBePublic={code !== null} />
      {shown.length > 0 && (
        <ul role="alert" className="w-full rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
          {shown.map((problem) => (
            <li key={problem}>{t(`search.label.problems.${problem}`)}</li>
          ))}
        </ul>
      )}
      {saveError && saveError.kind !== 'implausible' && (
        <p role="alert" className="w-full rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
          {t(`search.label.saveErrors.${saveError.kind}`)}
        </p>
      )}
      <div className="flex w-full flex-col gap-2">
        <Button className="w-full" isDisabled={saving || input === null || problems.length > 0} onPress={() => input && onSave(input)}>
          {saving ? t('search.label.saving') : t('search.label.add')}
        </Button>
        <Button variant="secondary" className="py-2" isDisabled={saving} onPress={onRetake}>
          {t('search.label.retake')}
        </Button>
      </div>
    </>
  )
}

/**
 * Reads a nutrition label with the AI, for a product no database has: the user checks the
 * values, keeps the food private (the default) or adds it to the Scale database, and it is
 * added to the foods being logged. The camera is on once the user agreed to it.
 */
export default function LabelReader({ code, video, cameraSlot, fullscreen, onCameraHiddenChange, onAdd }: LabelReaderProps) {
  const { t } = useTranslation()
  const me = useMe()
  const online = useOnline()
  const [photos, setPhotos] = useState<Photo[]>([])
  const [step, setStep] = useState<Step>({ kind: 'capture' })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<SaveError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  /** Why the consent dialog is open: to turn the camera on, or to save again (the server asked). */
  const [consentFor, setConsentFor] = useState<'camera' | FoodInput | null>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  const { quota, refresh: refreshQuota } = useAiQuota()

  const consented = hasFoodConsent(me)
  usePhotoUrls(photos)
  useEffect(() => () => request.current?.abort(), [])

  // The form takes the camera's place; it comes back for the next label.
  const hideCamera = step.kind === 'form'
  useEffect(() => {
    onCameraHiddenChange(hideCamera)
    return () => onCameraHiddenChange(false)
  }, [hideCamera, onCameraHiddenChange])

  /** The shot, or the photos chosen in the gallery (up to 2), read at once. */
  async function addPhotos(sources: (Blob | HTMLVideoElement)[]) {
    if (sources.length === 0) return
    setNotice(null)
    setStep({ kind: 'preparing' })
    try {
      const added = await preparePhotos(sources.slice(0, AI_LABEL_MAX_IMAGES))
      setPhotos(added)
      void read(added)
    } catch (error) {
      if (!(error instanceof UnreadableImageError)) console.warn('[label] could not prepare the photo', error)
      setStep({ kind: 'error', error: 'unreadable_photo' })
    }
  }

  async function read(toRead: Photo[]) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setStep({ kind: 'reading' })
    try {
      const answer = await readLabel(
        toRead.map(({ image }) => image),
        controller.signal,
      )
      // The server counted it, whatever the answer.
      refreshQuota()
      if (!answer.ok) {
        // `me` was out of date: the server has an older consent.
        if (answer.error === 'consent_required') {
          setStep({ kind: 'capture' })
          setConsentFor('camera')
        } else setStep({ kind: 'error', error: answer.error, reached: answer.scope && { scope: answer.scope, at: new Date() } })
        return
      }
      const { output } = answer
      setSaveError(null)
      setStep(output.ok ? { kind: 'form', draft: toDraft(output) } : { kind: 'refused', reason: output.reason })
    } catch {
      // Aborted: the tab was left, or the barcode changed.
    }
  }

  function startOver() {
    request.current?.abort()
    setPhotos([])
    setSaveError(null)
    setStep({ kind: 'capture' })
  }

  async function save(input: FoodInput) {
    setSaving(true)
    setSaveError(null)
    const result = await saveFood(input)
    setSaving(false)
    if (!result.ok) {
      if (result.error.kind === 'consent_required') setConsentFor(input)
      else setSaveError(result.error)
      return
    }
    onAdd(scaleFoodToFood(result.saved.food, code))
    setNotice(result.saved.keptPrivate ? t('search.label.keptPrivate') : null)
    startOver()
  }

  const consentDialog = (
    <ConsentDialog
      isOpen={consentFor !== null}
      body={t('consent.foodBody')}
      onClose={() => setConsentFor(null)}
      onAgreed={() => {
        const pending = consentFor
        setConsentFor(null)
        if (pending !== null && pending !== 'camera') void save(pending)
      }}
    />
  )

  if (!online && step.kind !== 'form') {
    return <p className="text-center text-sm text-ink-2">{t('search.label.errors.offline')}</p>
  }

  // The camera already shows barcodes; photos for the AI wait for the agreement.
  if (!consented) {
    return (
      <>
        <ConsentGate text={t('search.label.needsConsent')} action={t('search.label.agree')} onAsk={() => setConsentFor('camera')} />
        {consentDialog}
      </>
    )
  }

  // Fragments: the barcode tab lays everything out, so nothing moves between Barcode and Label.
  return (
    <>
      {step.kind === 'form' ? (
        <LabelForm
          draft={step.draft}
          code={code}
          photos={photos}
          saving={saving}
          saveError={saveError}
          onChange={(draft) => setStep({ kind: 'form', draft })}
          onSave={(input) => void save(input)}
          onRetake={startOver}
        />
      ) : (
        <CaptureView
          step={step}
          quota={quota}
          video={video}
          cameraSlot={cameraSlot}
          fullscreen={fullscreen}
          still={step.kind === 'capture' ? null : (photos[0]?.url ?? null)}
          notice={notice}
          onShoot={(video) => void addPhotos([video])}
          onGallery={() => galleryRef.current?.click()}
          onRetry={() => void read(photos)}
          onStartOver={startOver}
        />
      )}
      {step.kind !== 'form' && <QuotaReached kind="label" quota={quota} reached={step.kind === 'error' ? (step.reached ?? null) : null} />}
      <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={(e) => void addPhotos(filesFrom(e))} />
      {consentDialog}
    </>
  )
}
