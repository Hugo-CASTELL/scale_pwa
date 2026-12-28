import { CookingPot, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import Dot from '../components/Dot'

/** Not built yet: says so, and points to the search to log a meal meanwhile. */
export default function Kitchen() {
  const { t } = useTranslation()
  return (
    <main className="flex flex-1 flex-col items-center gap-4 px-page py-4 text-center">
      {/* Two soft rings around the pot. */}
      <div aria-hidden className="flex size-20 items-center justify-center rounded-full bg-accent-soft/40">
        <div className="flex size-14 items-center justify-center rounded-full bg-accent-soft">
          <CookingPot className="size-6 text-accent" strokeWidth={1.75} />
        </div>
      </div>
      <div className="flex max-w-xs flex-col gap-1.5">
        <span className="mx-auto rounded-full border border-line bg-field px-3 py-0.5 text-xs font-bold tracking-wide text-ink-2 uppercase">
          {t('kitchen.badge')}
        </span>
        <h2 className="font-display text-2xl font-semibold tracking-[-0.03em]">
          {t('kitchen.title')}
          <Dot />
        </h2>
        <p className="text-ink-2">{t('kitchen.body')}</p>
      </div>
      <Link
        to="/search"
        state={{ fromApp: true }}
        className="flex items-center gap-2 rounded-full bg-accent px-5 py-2 font-semibold text-paper outline-none transition duration-150 hover:bg-accent/90 active:scale-98 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <Search aria-hidden className="size-4" />
        {t('kitchen.logMeal')}
      </Link>
    </main>
  )
}
