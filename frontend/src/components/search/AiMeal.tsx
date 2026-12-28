import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Camera, Expand, Images, Shrink, Sparkles, X } from 'lucide-react'
import { Label, TextArea, TextField, ToggleButton, ToggleButtonGroup, type Key } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { AI_MAX_DESCRIPTION, AI_MAX_IMAGES, type AiImage, type AiMealEstimate } from '@scale/shared'
import { createAiFood, estimateMeal, type AiMealError } from '../../lib/aiMeal'
import { hasAiConsent, useMe } from '../../lib/auth'
import type { Food } from '../../lib/openFoodFacts'
import { resizeImage, UnreadableImageError } from '../../lib/resizeImage'
import { useCamera } from '../../lib/useCamera'
import { useFullscreen } from '../../lib/useFullscreen'
import { useOnline } from '../../lib/useOnline'
import { Button, CircleButton } from '../Buttons'
import ConsentDialog from '../ConsentDialog'
import NutritionSummary from './NutritionSummary'

/** Snap: one photo, sent at once. Describe: up to 4 photos and a description, sent on Guess. */
type Mode = 'snap' | 'describe'

/** A photo ready to send, and its thumbnail (an object URL, revoked when the photo goes). */
type Photo = { id: string; image: AiImage; url: string }

type Step =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'estimating' }
  | { kind: 'estimate'; estimate: AiMealEstimate }
  | { kind: 'refused'; reason: 'not_food' | 'unclear' }
  | { kind: 'error'; error: AiMealError | 'unreadable' }

type AiMealProps = {
  /** The estimate was confirmed: adds it at the estimated grams. */
  onAdd: (food: Food, grams: number) => void
  /** False while the sheet is collapsed or another tab is shown: the camera is then off. */
  active: boolean
}

const toggleStyle = [
  'rounded-full px-3 py-1 text-xs text-ink-2 outline-none transition duration-150',
  'data-[hovered]:text-ink data-[selected]:bg-ink data-[selected]:font-semibold data-[selected]:text-paper',
  'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
].join(' ')

/** Over the camera: light on a dark glass, readable on any picture. */
const overlayButton = 'bg-black/50 text-white backdrop-blur-sm data-[hovered]:bg-black/70'

const textAreaStyle = [
  'w-full resize-none rounded-xl border border-line bg-field px-3.5 py-2 placeholder:text-ink-2 outline-none',
  'data-[focused]:outline-2 data-[focused]:outline-offset-2 data-[focused]:outline-accent',
].join(' ')

type ViewfinderProps = {
  /** The photo to show instead of the camera: Snap's, while it is estimated and after. */
  still: string | null
  onVideo: (video: HTMLVideoElement | null) => void
  /** Full screen: fills its parent instead of a third of the screen. */
  full: boolean
}

/** The live camera, on while mounted. If there is none, says why: the gallery still works. */
function Viewfinder({ still, onVideo, full }: ViewfinderProps) {
  const { t } = useTranslation()
  const { video, ready, error } = useCamera()

  useEffect(() => {
    onVideo(ready ? video.current : null)
    return () => onVideo(null)
  }, [ready, onVideo, video])

  const height = full ? 'h-full' : 'h-[35svh]'

  return (
    <>
      <video
        ref={video}
        playsInline
        muted
        aria-label={t('search.ai.camera')}
        className={`block ${height} w-full object-cover ${error ? 'hidden' : ''}`}
      />
      {error && (
        <p role="alert" className={`flex ${height} items-center justify-center px-6 text-center text-sm text-white/80`}>
          {t(error === 'denied' ? 'search.ai.cameraDenied' : 'search.ai.cameraUnavailable')}
        </p>
      )}
      {still && <img src={still} alt={t('search.ai.photo', { n: 1 })} className="absolute inset-0 size-full object-cover" />}
    </>
  )
}

type StepKind = Step['kind']

/** What the line under the photos says. Idle with no photo: how this mode works. */
function statusText(t: TFunction, step: Step, hint: string): string {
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
      return hint
    case 'estimate':
      return ''
  }
}

/** Retrying makes sense after a failure, not after the AI's answer or a bad photo. */
function canRetry(step: Step): boolean {
  return step.kind === 'error' && step.error !== 'unreadable' && step.error !== 'unavailable'
}

const isBusy = (kind: StepKind) => kind === 'reading' || kind === 'estimating'

function StatusLine({ text }: { text: string }) {
  return (
    <p role="status" className="text-center text-sm text-ink-2 empty:hidden">
      {text}
    </p>
  )
}

function ModeToggle({ mode, onChange, isDisabled }: { mode: Mode; onChange: (mode: Mode) => void; isDisabled: boolean }) {
  const { t } = useTranslation()
  return (
    <ToggleButtonGroup
      aria-label={t('search.ai.modeLabel')}
      selectionMode="single"
      disallowEmptySelection
      isDisabled={isDisabled}
      selectedKeys={[mode]}
      onSelectionChange={(keys: Set<Key>) => onChange([...keys][0] as Mode)}
      className="flex self-start rounded-full border border-line p-0.5"
    >
      <ToggleButton id="snap" className={toggleStyle}>
        {t('search.ai.modes.snap')}
      </ToggleButton>
      <ToggleButton id="describe" className={toggleStyle}>
        {t('search.ai.modes.describe')}
      </ToggleButton>
    </ToggleButtonGroup>
  )
}

/** The photos go to an AI provider: asked before the camera turns on, not after. */
function ConsentGate({ onAsk }: { onAsk: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="m-auto flex flex-col items-center gap-4 py-2 text-center">
      <p className="text-sm text-ink-2">{t('search.ai.needsConsent')}</p>
      <Button className="px-6" onPress={onAsk}>
        {t('search.ai.turnOnCamera')}
      </Button>
    </div>
  )
}

/** Thumbnails of the photos. With `onRemove`, each has a remove button. */
function Thumbnails({ photos, onRemove }: { photos: Photo[]; onRemove?: (id: string) => void }) {
  const { t } = useTranslation()
  if (photos.length === 0) return null
  return (
    <ul aria-label={t('search.ai.photos')} className="flex w-full flex-wrap justify-center gap-2">
      {photos.map((photo, index) => (
        <li key={photo.id} className="relative">
          <img
            src={photo.url}
            alt={t('search.ai.photo', { n: index + 1 })}
            className="size-16 rounded-xl border border-line object-cover"
          />
          {onRemove && (
            <CircleButton
              icon={X}
              size="sm"
              label={t('search.ai.removePhoto', { n: index + 1 })}
              onPress={() => onRemove(photo.id)}
              className="absolute -top-2 -right-2"
            />
          )}
        </li>
      ))}
    </ul>
  )
}

/** How a photo can be added, whatever the mode. Disabled while no photo can be added. */
type PickerProps = {
  canShoot: boolean
  /** The phone's camera app, full screen and at full quality. */
  onCameraApp: () => void
  onGallery: () => void
}

type SnapViewProps = Omit<PickerProps, 'onCameraApp'> & {
  step: Step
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
function SnapView({ step, active, still, canShoot, onShoot, onGallery, onRetry, onStartOver }: SnapViewProps) {
  const { t } = useTranslation()
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const { ref, full, enter, exit } = useFullscreen<HTMLDivElement>()

  // Leaving the tab leaves full screen.
  useEffect(() => {
    if (!active) exit()
  }, [active, exit])

  function shoot() {
    if (!video) return
    onShoot(video) // Reads the frame at once, before the camera moves on.
    exit()
  }

  return (
    <>
      <div
        ref={ref}
        className={`overflow-hidden bg-black ${full ? 'fixed inset-0 z-50' : 'relative w-full rounded-3xl'}`}
      >
        {active ? <Viewfinder still={still} onVideo={setVideo} full={full} /> : <div className="h-[35svh]" />}
        <div
          className={`absolute inset-x-0 flex items-center justify-center ${full ? 'bottom-[max(1.5rem,env(safe-area-inset-bottom))]' : 'bottom-3'}`}
        >
          <CircleButton
            icon={full ? Shrink : Expand}
            label={t(full ? 'search.ai.exitFullscreen' : 'search.ai.fullscreen')}
            variant="ghost"
            onPress={full ? exit : enter}
            className={`absolute left-4 ${overlayButton}`}
          />
          <CircleButton
            icon={Camera}
            size="lg"
            label={t('search.ai.shutter')}
            isDisabled={!canShoot || video === null}
            onPress={shoot}
            className="border-4 border-white/80 bg-white/20 text-white backdrop-blur-sm data-[hovered]:bg-white/30"
          />
          <CircleButton
            icon={Images}
            label={t('search.ai.gallery')}
            variant="ghost"
            isDisabled={!canShoot}
            onPress={() => {
              exit()
              onGallery()
            }}
            className={`absolute right-4 ${overlayButton}`}
          />
        </div>
      </div>
      <StatusLine text={statusText(t, step, still ? '' : t('search.ai.hintSnap'))} />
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
function DescribeView({ step, photos, description, onDescriptionChange, canShoot, onCameraApp, onGallery, onRemove, onGuess }: DescribeViewProps) {
  const { t } = useTranslation()
  const busy = isBusy(step.kind)
  const hint = photos.length === 0 ? t('search.ai.hintDescribe', { max: AI_MAX_IMAGES }) : ''

  return (
    <>
      <div className="flex items-center justify-center gap-4">
        <CircleButton icon={Camera} variant="discrete" label={t('search.ai.shutter')} isDisabled={!canShoot} onPress={onCameraApp} />
        <CircleButton icon={Images} variant="discrete" label={t('search.ai.gallery')} isDisabled={!canShoot} onPress={onGallery} />
      </div>
      <Thumbnails photos={photos} onRemove={busy ? undefined : onRemove} />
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
      <Thumbnails photos={photos} />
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
  /** Just agreed in the dialog, before `me` shows it. */
  const [agreed, setAgreed] = useState(false)
  /** Why the consent dialog is open: to turn the camera on, or to send again (the server asked). */
  const [consentFor, setConsentFor] = useState<'camera' | 'send' | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)

  const consented = agreed || hasAiConsent(me)

  // The thumbnails' URLs, revoked once the photos are gone.
  const urls = useRef(new Set<string>())
  useEffect(() => {
    const live = new Set(photos.map(({ url }) => url))
    for (const url of urls.current) if (!live.has(url)) URL.revokeObjectURL(url)
    urls.current = live
  }, [photos])
  useEffect(
    () => () => {
      request.current?.abort()
      for (const url of urls.current) URL.revokeObjectURL(url)
    },
    [],
  )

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
      if (!answer.ok) {
        // `me` was out of date: the server has an older consent.
        if (answer.error === 'consent_required') {
          setStep({ kind: 'idle' })
          setConsentFor('send')
        } else setStep({ kind: 'error', error: answer.error })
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
      added = await Promise.all(
        sources.slice(0, room).map(async (source) => {
          const { image, blob } = await resizeImage(source)
          return { id: crypto.randomUUID(), image, url: URL.createObjectURL(blob) }
        }),
      )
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

  function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    // Cleared, so choosing the same photo again still fires `change`.
    e.target.value = ''
    void addPhotos(files)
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
        setAgreed(true)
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
        <ConsentGate onAsk={() => setConsentFor('camera')} />
        {consentDialog}
      </>
    )
  }

  return (
    <div className="flex w-full flex-col items-center gap-4 py-2">
      <ModeToggle mode={mode} onChange={changeMode} isDisabled={busy} />

      {step.kind === 'estimate' ? (
        <EstimateView estimate={step.estimate} photos={photos} onAdd={() => add(step.estimate)} onStartOver={startOver} />
      ) : mode === 'snap' ? (
        <SnapView
          canShoot={canShoot}
          onGallery={pickerProps.onGallery}
          step={step}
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
          photos={photos}
          description={description}
          onDescriptionChange={setDescription}
          onRemove={removePhoto}
          onGuess={() => void send(photos)}
        />
      )}

      {/* `capture` opens the camera app directly; without it, the gallery is offered. */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFiles} />
      <input ref={galleryRef} type="file" accept="image/*" multiple={mode === 'describe'} hidden onChange={onFiles} />

      {consentDialog}
    </div>
  )
}
