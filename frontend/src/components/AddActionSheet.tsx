import { ScanBarcode, Search, Sparkles, X, type LucideIcon } from 'lucide-react'
import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { CircleButton } from './Buttons'
import Dot from './Dot'
import type { SearchTab } from './search/SearchSheet'

type Action = { id: 'food' | 'scan' | 'ai'; icon: LucideIcon; tab: SearchTab }

/** Labels are `addSheet.<id>`. */
const actions: Action[] = [
  { id: 'food', icon: Search, tab: 'search' },
  { id: 'scan', icon: ScanBarcode, tab: 'scan' },
  { id: 'ai', icon: Sparkles, tab: 'ai' },
]

const tile = [
  'flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-field p-3 text-left outline-none transition duration-150',
  // Three tiles: the last one takes the whole row.
  'odd:last:col-span-2',
  'data-[hovered]:bg-line/40 data-[pressed]:scale-98',
  'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
].join(' ')

type AddActionSheetProps = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/**
 * What to add, in a sheet that slides up from the bottom edge: a tile per action, each
 * opening the search page on its tab. Weights are logged on Track. Closes on the cross,
 * Escape or a tap outside.
 */
export default function AddActionSheet({ isOpen, onOpenChange }: AddActionSheetProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()

  function choose({ tab }: Action) {
    onOpenChange(false)
    void navigate('/search', { state: { fromApp: true, tab } })
  }

  return (
    <ModalOverlay
      isDismissable
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      className={[
        'fixed inset-0 z-20 flex items-end justify-center bg-ink/40',
        'transition-opacity duration-200 data-[entering]:opacity-0 data-[exiting]:opacity-0',
      ].join(' ')}
    >
      <Modal
        className={[
          'w-full max-w-sm rounded-t-[28px] border border-b-0 border-line bg-paper px-page pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl',
          'transition-transform duration-200 ease-out motion-reduce:transition-none',
          'data-[entering]:translate-y-full data-[exiting]:translate-y-full',
        ].join(' ')}
      >
        <Dialog className="outline-none">
          {({ close }) => (
            <>
              <div className="mb-3 flex items-center justify-between">
                <Heading slot="title" className="font-display text-2xl font-semibold tracking-[-0.03em]">
                  {t('addSheet.title')}
                  <Dot />
                </Heading>
                <CircleButton variant="discrete" size="sm" icon={X} label={t('addSheet.close')} onPress={close} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {actions.map((action) => (
                  <Button key={action.id} className={tile} onPress={() => choose(action)}>
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-paper">
                      <action.icon className="size-5" aria-hidden />
                    </span>
                    <span className="text-sm font-bold">{t(`addSheet.${action.id}`)}</span>
                  </Button>
                ))}
              </div>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
