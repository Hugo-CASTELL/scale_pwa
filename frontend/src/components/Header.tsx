import { useEffect } from "react"
import type { ParseKeys } from "i18next"
import { useTranslation } from "react-i18next"
import { useMatches } from "react-router"
import { useDayName, useLogDate } from "../lib/useLogDate"

/**
 * Route `handle` read by the Header: which translation names the page. With
 * `titleIsLogDate`, the title shows the Food Log's day instead ("Today", "Wed, Dec 23").
 */
export type RouteHandle = { titleKey: ParseKeys; titleIsLogDate?: true }

export default function Header() {
  const { t } = useTranslation()
  const matches = useMatches()
  const dayName = useDayName(useLogDate(), "short")

  const handle = matches
    .map((match) => match.handle as RouteHandle | undefined)
    .find((handle) => handle?.titleKey !== undefined)
  const pageName = handle ? t(handle.titleKey) : "Scale"
  const title = handle?.titleIsLogDate ? dayName : pageName

  useEffect(() => {
    // The tab still says which page it is: "Today · Food Log".
    document.title = handle?.titleIsLogDate ? `${dayName} · ${pageName}` : pageName
  }, [handle, dayName, pageName])

  return (
    <header className="sticky w-full top-0 z-10 bg-paper pt-[env(safe-area-inset-top)]">
      {/* Fixed height (--header-h in style.css): sticky bars of the pages go right under it. */}
      <h1 className="h-13 truncate px-page leading-13 \
                     text-xl text-ink font-black font-display \
                     uppercase tracking-wide">
        {title}
      </h1>
    </header>
  )
}