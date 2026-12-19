import { CookingPot, GraphPath, LayoutDashboard, Plus, Settings2, Weight, type LucideIcon } from 'lucide-react'
import { Button } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router'
import { useOnline } from '../lib/useOnline'

const item = [
  'flex flex-1 flex-col items-center justify-center gap-1 text-xs outline-none transition duration-150',
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
].join(' ')

const inactive = 'text-ink-2 hover:text-ink active:text-ink'
const active = 'font-black text-accent [&>svg]:fill-current'

type NavItemProps = { icon: LucideIcon; title: string }

function NavLinkItem({ to, icon: Icon, title }: NavItemProps & { to: string }) {
  return (
    <NavLink to={to} className={({ isActive }) => `${item} ${isActive ? active : inactive}`}>
      <Icon className="size-6" aria-hidden />
      {title}
    </NavLink>
  )
}

/** Round icon-only button. `label` is what screen readers announce. */
function CircleButton({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <Button
      aria-label={label}
      className={[
        'flex size-11 shrink-0 items-center justify-center rounded-full bg-ink text-paper',
        'outline-none transition duration-150 data-[pressed]:scale-95',
        'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
      ].join(' ')}
    >
      <Icon className="size-6" aria-hidden />
    </Button>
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
            className="flex-1 rounded-lg border border-line bg-field px-3 py-2 text-ink-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {t('nav.searchFood')}
          </Link>
          <CircleButton icon={Weight} label={t('nav.logWeight')} />
        </div>
        <div className="mx-auto flex h-16 max-w-sm border-t border-line">
          <NavLinkItem to="/track" icon={GraphPath} title={t('nav.track')} />
          <NavLinkItem to="/food-log" icon={LayoutDashboard} title={t('nav.foodLog')} />
          <div className="flex flex-1 items-center justify-center">
            <CircleButton icon={Plus} label={t('nav.add')} />
          </div>
          <NavLinkItem to="/kitchen" icon={CookingPot} title={t('nav.kitchen')} />
          <NavLinkItem to="/more" icon={Settings2} title={t('nav.more')} />
        </div>
      </nav>
    </footer>
  )
}
