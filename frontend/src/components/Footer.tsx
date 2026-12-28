import { CookingPot, GraphPath, Plus, Settings2, Weight, type LucideIcon, BowlChopsticks, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DialogTrigger } from 'react-aria-components'
import { Link, NavLink, useNavigate } from 'react-router'
import { useOnline } from '../lib/useOnline'
import AddActionSheet from './AddActionSheet'
import { CircleButton } from './Buttons'
import WeightDialog from './WeightDialog'

const item = [
  'relative isolate overflow-hidden flex flex-1 flex-col items-center justify-center gap-1 text-xs outline-none transition duration-150',
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
].join(' ')

const inactive = 'text-ink-2 hover:text-ink active:text-ink'
const active = 'font-black text-accent [&>svg]:fill-current'

type NavItemProps = { icon: LucideIcon; title: string }

function NavLinkItem({ to, icon: Icon, title }: NavItemProps & { to: string }) {
  // Bumped on each tap: the new key remounts the ring, which replays its animation.
  const [taps, setTaps] = useState(0)

  return (
    <NavLink
      to={to}
      onClick={() => setTaps((n) => n + 1)}
      className={({ isActive }) => `${item} ${isActive ? active : inactive}`}
    >
      {taps > 0 && (
        <span
          key={taps}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 -z-10 -mt-7 -ml-7 size-14 rounded-full bg-accent opacity-0 motion-safe:animate-shockwave"
        />
      )}
      <Icon className="size-6" aria-hidden />
      {title}
    </NavLink>
  )
}

/**
 * Search bar and navigation menu, fixed at the bottom of every signed-in page.
 * The <footer> stays in the page flow and reserves the bar's height (two h-16 rows + safe area),
 * so the end of a long page is never hidden behind the fixed <nav>.
 */
export default function Footer() {
  const { t } = useTranslation()
  const online = useOnline()
  const navigate = useNavigate()
  const [addOpen, setAddOpen] = useState(false)
  // Opened from the add sheet. The weight button in the top row has its own DialogTrigger.
  const [weightOpen, setWeightOpen] = useState(false)

  return (
    <footer className="h-[calc(8rem+env(safe-area-inset-bottom))] shrink-0">
      <nav
        aria-label={t('nav.label')}
        className="fixed inset-x-0 bottom-0 z-10 bg-paper pb-[env(safe-area-inset-bottom)]"
      >
        {!online && (
          <p className="mx-auto max-w-sm px-page text-center text-xs text-ink-2">
            {t('nav.offline')}
          </p>
        )}
        <div className="mx-auto flex h-16 max-w-sm items-center gap-3 px-page">
          {/* Looks like a TextInput, but opens the search page. */}
          <Link
            to="/search"
            state={{ fromApp: true }}
            className="flex-1 rounded-full border border-line bg-field px-4 py-2 text-ink-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {t('nav.searchFood')}
          </Link>
          <CircleButton
            icon={Sparkles}
            label={t('nav.ai')}
            onPress={() => void navigate('/search', { state: { fromApp: true, tab: 'ai' } })}
          />
          <DialogTrigger>
            <CircleButton icon={Weight} label={t('nav.logWeight')} />
            <WeightDialog />
          </DialogTrigger>
        </div>
        <div className="mx-auto flex h-16 max-w-sm border-t border-line">
          <NavLinkItem to="/track" icon={GraphPath} title={t('nav.track')} />
          <NavLinkItem to="/food-log" icon={BowlChopsticks} title={t('nav.foodLog')} />
          <div className="flex flex-1 items-center justify-center">
            <CircleButton
              icon={Plus}
              label={t('nav.add')}
              onPress={() => setAddOpen(true)}
            />
          </div>
          <NavLinkItem to="/kitchen" icon={CookingPot} title={t('nav.kitchen')} />
          <NavLinkItem to="/more" icon={Settings2} title={t('nav.more')} />
        </div>
      </nav>
      <AddActionSheet isOpen={addOpen} onOpenChange={setAddOpen} onWeight={() => setWeightOpen(true)} />
      <WeightDialog isOpen={weightOpen} onOpenChange={setWeightOpen} />
    </footer>
  )
}
