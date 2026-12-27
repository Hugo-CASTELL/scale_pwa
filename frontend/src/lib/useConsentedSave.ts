import { useState } from 'react'
import { hasCurrentConsent, useMe } from './auth'

type Save = () => Promise<void>

/**
 * Runs a save that stores a plan, once the current consent is given: a plan is data the consent
 * of version 1 didn't name, and the server refuses it without the newer one. Render a
 * ConsentDialog with `consent`: it opens when the consent is missing, and saves once agreed.
 */
export function useConsentedSave(what: string) {
  const me = useMe()
  /** The save waiting for the consent. */
  const [pending, setPending] = useState<Save | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  /** `consented`: just agreed in the dialog, before `me` shows it. */
  async function run(save: Save, consented = false) {
    if (!consented && !hasCurrentConsent(me)) {
      // A function in state: wrapped, or React would call it.
      setPending(() => save)
      return
    }
    setBusy(true)
    setFailed(false)
    try {
      await save()
    } catch (error) {
      console.warn(`[track] could not save ${what}`, error)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const consent = {
    isOpen: pending !== null,
    onClose: () => setPending(null),
    onAgreed: () => {
      const save = pending
      setPending(null)
      if (save) void run(save, true)
    },
  }

  return { run, busy, failed, consent }
}
