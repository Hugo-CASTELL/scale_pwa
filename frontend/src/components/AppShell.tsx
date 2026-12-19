import { Outlet } from 'react-router'

/**
 * Layout route for every page: the outer frame only (width, full height).
 * No padding here, so the sticky Header can sit flush with the edges:
 * pages render their own <main> with their own padding (px-page for the sides).
 * The safe-area insets need viewport-fit=cover in index.html.
 */
export default function AppShell() {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-sm flex-col">
      <Outlet />
    </div>
  )
}
