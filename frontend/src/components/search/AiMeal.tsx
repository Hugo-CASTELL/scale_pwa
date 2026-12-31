import { useEffect, useRef, useState } from 'react'
import { Camera, Images, Sparkles } from 'lucide-react'
import { Label, TextArea, TextField } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { AI_MAX_DESCRIPTION, AI_MAX_IMAGES, type AiMealEstimate, type AiQuotaScope } from '@scale/shared'
import { createAiFood, estimateMeal } from '../../lib/aiMeal'
import { useAiQuota, type ReadQuota } from '../../lib/aiQuota'
import type { AiError } from '../../lib/aiRequest'
import { hasAiConsent, useMe } from '../../lib/auth'
import type { Food } from '../../lib/openFoodFacts'
import { filesFrom, preparePhotos, usePhotoUrls, type Photo } from '../../lib/photos'
import { UnreadableImageError } from '../../lib/resizeImage'
import { useFullscreen } from '../../lib/useFullscreen'
import { useOnline } from '../../lib/useOnline'
import { Button, CircleButton } from '../Buttons'
import ConsentDialog from '../ConsentDialog'
import ConsentGate from './ConsentGate'
import ModeToggle from './ModeToggle'
import NutritionSummary from './NutritionSummary'
import PhotoThumbnails from './PhotoThumbnails'
import QuotaTag, { QuotaReached } from './QuotaTag'
import Viewfinder, { CAMERA_HEIGHT, CameraControls, StatusLine } from './Viewfinder'

/** Snap: one photo, sent at once. Describe: up to 4 photos and a description, sent on Guess. */
type Mode = 'snap' | 'describe'

type Step =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'estimating' }
  | { kind: 'estimate'; estimate: AiMealEstimate }
  | { kind: 'refused'; reason: 'not_food' | 'unclear' }
  | { kind: 'error'; error: AiError | 'unreadable'; reached?: { scope: AiQuotaScope; at: Date } }

type AiMealProps = {
  /** The estimate was confirmed: adds it at the estimated grams. */
  onAdd: (food: Food, grams: number) => void
  /** False while the sheet is collapsed or another tab is shown: the camera is then off. */
  active: boolean
}

const textAreaStyle = [
  'w-full resize-none rounded-xl border border-line bg-field px-3.5 py-2 placeholder:text-ink-2 outline-none',
  'data-[focused]:outline-2 data-[focused]:outline-offset-2 data-[focused]:outline-accent',
].join(' ')

type StepKind = Step['kind']

/** What the line under the photos says. */
function statusText(t: TFunction, step: Step): string {
  switch (step.kind) {
    case 'reading':
      return t('search.ai.reading')
    case 'estimating':
      return t('search.ai.estimating')
    case 'refused':
      return t(step.reason === 'not_food' ? 'search.ai.notFood' : 'search.ai.unclear')
    case 'error':
      return t(`search.ai.errors.${step.error}`)
    case 'idle':
    case 'estimate':
      return ''
  }
}

/** Retrying makes sense after a failure, not after the AI's answer, a bad photo or a reached limit. */
function canRetry(step: Step): boolean {
  return step.kind === 'error' && step.error !== 'unreadable' && step.error !== 'unavailable' && step.error !== 'quota_reached'
}

const isBusy = (kind: StepKind) => kind === 'reading' || kind === 'estimating'

/** How a photo can be added, whatever the mode. Disabled while no photo can be added. */
type PickerProps = {
  canShoot: boolean
  /** The phone's camera app, full screen and at full quality. */
  onCameraApp: () => void
  onGallery: () => void
}

type SnapViewProps = Omit<PickerProps, 'onCameraApp'> & {
  step: Step
  quota: ReadQuota | null
  /** On while the tab is shown. */
  active: boolean
  /** The photo taken, shown over the camera until the next one. */
  still: string | null
  onShoot: (video: HTMLVideoElement) => void
  onRetry: () => void
  onStartOver: () => void
}

/**
 * Snap: the live camera, with its buttons over it. One photo, sent as soon as it's taken.
 * It can go full screen; taking the photo comes back, to show the answer.
 */
function SnapView({ step, quota, active, still, canShoot, onShoot, onGallery, onRetry, onStartOver }: SnapViewProps) {
  const { t } = useTranslation()
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const { ref, full, enter, exit } = useFullscreen<HTMLDivElement>()

  // Leaving the tab leaves full screen.
  useEffect(() => {
    if (!active) exit()
  }, [active, exit])

  return (
    <>
      <div
        ref={ref}
        className={`overflow-hidden bg-black ${full ? 'fixed inset-0 z-50' : 'relative w-full rounded-3xl'}`}
      >
        {active ? <Viewfinder still={still} onVideo={setVideo} full={full} /> : <div className={CAMERA_HEIGHT} />}
        <QuotaTag kind="meal" quota={quota} overlay full={full} />
        <CameraControls
          full={full}
          enter={enter}
          exit={exit}
          video={video}
          canShoot={canShoot}
          shutterLabel={t('search.ai.shutter')}
          onShoot={onShoot}
          onGallery={onGallery}
        />
      </div>
      <StatusLine text={statusText(t, step)} />
      <div className="flex w-full flex-col gap-2 empty:hidden">
        {canRetry(step) && (
          <Button className="w-full" onPress={onRetry}>
            {t('search.ai.tryAgain')}
          </Button>
        )}
        {/* The photo covers the camera after a refusal or failure: this brings the camera back. */}
        {still && !isBusy(step.kind) && (
          <Button variant="secondary" className="py-2" onPress={onStartOver}>
            {t('search.ai.startOver')}
          </Button>
        )}
      </div>
    </>
  )
}

type DescribeViewProps = PickerProps & {
  step: Step
  quota: ReadQuota | null
  photos: Photo[]
  description: string
  onDescriptionChange: (description: string) => void
  onRemove: (id: string) => void
  onGuess: () => void
}

/**
 * Describe: no live camera, the phone's camera app or the gallery adds each photo. Up to 4,
 * and a description, sent on Guess.
 */
function DescribeView({ step, quota, photos, description, onDescriptionChange, canShoot, onCameraApp, onGallery, onRemove, onGuess }: DescribeViewProps) {
  const { t } = useTranslation()
  const busy = isBusy(step.kind)

  return (
    <>
      <QuotaTag kind="meal" quota={quota} />
      <div className="flex items-center justify-center gap-4">
        <CircleButton icon={Camera} variant="discrete" label={t('search.ai.shutter')} isDisabled={!canShoot} onPress={onCameraApp} />
        <CircleButton icon={Images} variant="discrete" label={t('search.ai.gallery')} isDisabled={!canShoot} onPress={onGallery} />
      </div>
      <PhotoThumbnails photos={photos} onRemove={busy ? undefined : onRemove} />
      <TextField
        value={description}
        onChange={onDescriptionChange}
        maxLength={AI_MAX_DESCRIPTION}
        isDisabled={busy}
        className="flex w-full flex-col gap-1"
      >
        <Label className="text-sm text-ink-2">{t('search.ai.descriptionLabel')}</Label>
        <TextArea rows={2} placeholder={t('search.ai.descriptionPlaceholder')} className={textAreaStyle} />
      </TextField>
      <Button className="w-full" isDisabled={busy || photos.length === 0} onPress={onGuess}>
        {canRetry(step) ? t('search.ai.tryAgain') : t('search.ai.guess')}
      </Button>
    </>
  )
}

type EstimateViewProps = {
  estimate: AiMealEstimate
  photos: Photo[]
  onAdd: () => void
  onStartOver: () => void
}

/** The AI's answer, labelled as such. Nothing is added until Add is pressed. */
function EstimateView({ estimate, photos, onAdd, onStartOver }: EstimateViewProps) {
  const { t } = useTranslation()
  return (
    <>
      <PhotoThumbnails photos={photos} />
      <div className="flex w-full flex-col gap-2 rounded-2xl border border-line p-3">
        <span className="inline-flex items-center gap-1 self-start rounded-full bg-field px-2 py-0.5 text-xs font-semibold text-accent">
          <Sparkles className="size-3.5" aria-hidden />
          {t('search.ai.label')}
        </span>
        <span className="wrap-anywhere font-semibold text-ink">{estimate.name}</span>
        <span className="flex items-center gap-3 text-sm text-ink-2">
          <NutritionSummary {...estimate} />
          <span>{t('search.perGrams', { grams: Math.round(estimate.grams) })}</span>
        </span>
        <p className="text-xs text-ink-2">{t('search.ai.disclaimer')}</p>
      </div>
      <div className="flex w-full flex-col gap-2">
        <Button className="w-full" onPress={onAdd}>
          {t('search.ai.add')}
        </Button>
        <Button variant="secondary" className="py-2" onPress={onStartOver}>
          {t('search.ai.startOver')}
        </Button>
      </div>
    </>
  )
}

/**
 * Photos of a meal, estimated by an AI on our server: its name, weight, calories and macros.
 * In Snap, the camera is on, like the barcode scanner, once the user agreed to send photos to
 * the AI. In Describe, the phone's camera app takes each photo.
 * Nothing is added until the user presses Add, and nothing is saved to any food database.
 */
export default function AiMeal({ onAdd, active }: AiMealProps) {
  const { t, i18n } = useTranslation()
  const me = useMe()
  const online = useOnline()
  const [mode, setMode] = useState<Mode>('snap')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [description, setDescription] = useState('')
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  /** Why the consent dialog is open: to turn the camera on, or to send again (the server asked). */
  const [consentFor, setConsentFor] = useState<'camera' | 'send' | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  const { quota, refresh: refreshQuota } = useAiQuota()

  const consented = hasAiConsent(me)

  usePhotoUrls(photos)
  useEffect(() => () => request.current?.abort(), [])

  const busy = isBusy(step.kind)
  // Snap shows its photo over the camera, from the shot until the next one.
  const still = mode === 'snap' && step.kind !== 'idle' && photos.length > 0 ? photos[0].url : null
  const canShoot = !busy && step.kind !== 'estimate' && still === null && (mode === 'snap' || photos.length < AI_MAX_IMAGES)

  async function send(toSend: Photo[], justAgreed = false) {
    if (toSend.length === 0) return
    if (!justAgreed && !consented) {
      setConsentFor('send')
      return
    }
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setStep({ kind: 'estimating' })
    try {
      const answer = await estimateMeal(
        {
          images: toSend.map(({ image }) => image),
          description: mode === 'describe' && description.trim() ? description.trim() : undefined,
          language: i18n.language,
        },
        controller.signal,
      )
      // The server counted it, whatever the answer.
      refreshQuota()
      if (!answer.ok) {
        // `me` was out of date: the server has an older consent.
        if (answer.error === 'consent_required') {
          setStep({ kind: 'idle' })
          setConsentFor('send')
        } else setStep({ kind: 'error', error: answer.error, reached: answer.scope && { scope: answer.scope, at: new Date() } })
        return
      }
      const { output } = answer
      setStep(output.ok ? { kind: 'estimate', estimate: output } : { kind: 'refused', reason: output.reason })
    } catch {
      // Aborted: the tab was left, or another request replaced this one.
    }
  }

  /** Prepares the photos (camera frame or gallery files): in Snap, sends the one at once. */
  async function addPhotos(sources: (Blob | HTMLVideoElement)[]) {
    if (sources.length === 0) return
    const room = mode === 'snap' ? 1 : AI_MAX_IMAGES - photos.length
    setStep({ kind: 'reading' })
    let added: Photo[]
    try {
      added = await preparePhotos(sources.slice(0, room))
    } catch (error) {
      if (!(error instanceof UnreadableImageError)) console.warn('[ai] could not prepare the photo', error)
      setStep({ kind: 'error', error: 'unreadable' })
      return
    }
    if (mode === 'snap') {
      setPhotos(added)
      void send(added)
    } else {
      setPhotos((photos) => [...photos, ...added].slice(0, AI_MAX_IMAGES))
      setStep({ kind: 'idle' })
    }
  }

  function removePhoto(id: string) {
    setPhotos((photos) => photos.filter((photo) => photo.id !== id))
    setStep({ kind: 'idle' })
  }

  function startOver() {
    request.current?.abort()
    setPhotos([])
    setDescription('')
    setStep({ kind: 'idle' })
  }

  function changeMode(next: Mode) {
    setMode(next)
    startOver()
  }

  function add(estimate: AiMealEstimate) {
    const { food, grams } = createAiFood(estimate)
    onAdd(food, grams)
    startOver()
  }

  const toggle = (
    <ModeToggle
      label={t('search.ai.modeLabel')}
      options={[
        { id: 'snap', label: t('search.ai.modes.snap') },
        { id: 'describe', label: t('search.ai.modes.describe') },
      ]}
      value={mode}
      onChange={changeMode}
      isDisabled={busy}
    />
  )

  const pickerProps: PickerProps = {
    canShoot,
    onCameraApp: () => cameraRef.current?.click(),
    onGallery: () => galleryRef.current?.click(),
  }

  const consentDialog = (
    <ConsentDialog
      isOpen={consentFor !== null}
      body={t('consent.aiBody')}
      onClose={() => setConsentFor(null)}
      onAgreed={() => {
        const reason = consentFor
        setConsentFor(null)
        if (reason === 'send') void send(photos, true)
      }}
    />
  )

  if (!online && step.kind !== 'estimate') {
    return <p className="m-auto text-center text-sm text-ink-2">{t('search.ai.errors.offline')}</p>
  }

  if (!consented) {
    return (
      <>
        <ConsentGate text={t('search.ai.needsConsent')} action={t('search.ai.turnOnCamera')} onAsk={() => setConsentFor('camera')} />
        {consentDialog}
      </>
    )
  }

  return (
    <div className="flex w-full flex-col items-center gap-4 py-2">
      {/* Rendered once, above every view: it stays in place when the mode changes. */}
      {toggle}
      {step.kind === 'estimate' ? (
        <EstimateView estimate={step.estimate} photos={photos} onAdd={() => add(step.estimate)} onStartOver={startOver} />
      ) : mode === 'snap' ? (
        <SnapView
          canShoot={canShoot}
          onGallery={pickerProps.onGallery}
          step={step}
          quota={quota}
          active={active}
          still={still}
          onShoot={(video) => void addPhotos([video])}
          onRetry={() => void send(photos)}
          onStartOver={startOver}
        />
      ) : (
        <DescribeView
          {...pickerProps}
          step={step}
          quota={quota}
          photos={photos}
          description={description}
          onDescriptionChange={setDescription}
          onRemove={removePhoto}
          onGuess={() => void send(photos)}
        />
      )}
      {step.kind !== 'estimate' && <QuotaReached kind="meal" quota={quota} reached={step.kind === 'error' ? (step.reached ?? null) : null} />}

      {/* `capture` opens the camera app directly; without it, the gallery is offered. */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void addPhotos(filesFrom(e))} />
      <input ref={galleryRef} type="file" accept="image/*" multiple={mode === 'describe'} hidden onChange={(e) => void addPhotos(filesFrom(e))} />

      {consentDialog}
    </div>
  )
}
