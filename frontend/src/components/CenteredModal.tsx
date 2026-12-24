import type { ReactNode } from 'react'
import { Modal, ModalOverlay } from 'react-aria-components'

type CenteredModalProps = {
  children: ReactNode
  /** Leave both out inside a DialogTrigger, which opens and closes it. */
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
}

/**
 * A card in the middle of the screen over a dimmed page, for a <Dialog>. Closes on Escape
 * or a tap outside.
 */
export default function CenteredModal({ children, isOpen, onOpenChange }: CenteredModalProps) {
  return (
    <ModalOverlay
      isDismissable
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      className={[
        'fixed inset-0 z-20 flex items-center justify-center bg-ink/40 px-page',
        'transition-opacity duration-150 data-[entering]:opacity-0 data-[exiting]:opacity-0',
      ].join(' ')}
    >
      <Modal
        className={[
          'w-full max-w-xs rounded-[28px] border border-line bg-paper p-6 shadow-xl',
          'transition duration-150 data-[entering]:scale-95 data-[exiting]:scale-95',
        ].join(' ')}
      >
        {children}
      </Modal>
    </ModalOverlay>
  )
}
