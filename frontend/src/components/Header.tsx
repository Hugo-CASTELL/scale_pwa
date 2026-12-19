import { useEffect } from "react"
import type { ParseKeys } from "i18next"
import { useTranslation } from "react-i18next"
import { useMatches } from "react-router"

/** Route `handle` read by the Header: which translation to show as the page title. */
export type RouteHandle = { titleKey: ParseKeys }

export default function Header() {
  const { t } = useTranslation()
  const matches = useMatches()

  const titleKey = matches
    .map((match) => (match.handle as RouteHandle | undefined)?.titleKey)
    .find((key) => key !== undefined)
  const title = titleKey ? t(titleKey) : 'Scale'

  useEffect(() => {
    document.title = title
  }, [title])

  return (
    <header className="sticky w-full top-0 z-10 bg-paper pt-[env(safe-area-inset-top)]">
      <h1 className="px-page py-3 \
                     text-xl text-ink font-black font-display \
                     uppercase tracking-wide">
        {title}
      </h1>
    </header>
  )
}