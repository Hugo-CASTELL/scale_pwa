import { useEffect } from "react"
import { useMatches } from "react-router"


export default function Header() {
  const matches = useMatches()

  const title = matches
    .map((match) => (match.handle as { title?: string } | undefined)?.title)
    .find((title) => title !== undefined) ?? 'Scale'
  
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