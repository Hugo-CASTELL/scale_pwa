import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router'
import { useAuth } from './lib/auth'
import { LoginScreen } from './pages/LoginScreen'
import FoodLog from './pages/FoodLog'
import Kitchen from './pages/Kitchen'
import Legal from './pages/Legal'
import More from './pages/More'
import QuizzPage from './pages/QuizzPage'
import Search from './pages/Search'
import Tips from './pages/Tips'
import AppShell from './components/AppShell'
import ErrorScreen from './components/ErrorScreen'
import Footer from './components/Footer'
import Header, { type RouteHandle } from './components/Header'
import Track from './pages/Track'

/**
 * Guard for pages that need a user.
 * Sends signed-out visitors to /login, remembering where they were going.
 */
function RequireAuth() {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'loading') return null
  if (auth.status === 'signed-out') return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}

/** Layout for the main pages: title on top, navigation at the bottom. */
function MainLayout() {
  return (
    <>
      <Header />
      <Outlet />
      <Footer />
    </>
  )
}

/** Layout for pages only for signed-out visitors: once signed in, go back where they came from. */
function GuestOnly() {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'loading') return null
  if (auth.status === 'signed-in') {
    const from = (location.state as { from?: Location } | null)?.from?.pathname ?? '/food-log'
    return <Navigate to={from} replace />
  }
  return <Outlet />
}

const router = createBrowserRouter([
  {
    element: <AppShell />,
    errorElement: <ErrorScreen />,
    children: [
      {
        element: <GuestOnly />,
        children: [{ path: '/login', element: <LoginScreen /> }],
        handle: { titleKey: 'login.title' } satisfies RouteHandle,
      },
      // Signed in or not: the sign-in screen links to it.
      { path: '/legal', element: <Legal /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <MainLayout />,
            children: [
              { path: '/track', element: <Track />, handle: { titleKey: 'nav.trackTitle' } satisfies RouteHandle },
              { path: '/food-log', element: <FoodLog />, handle: { titleKey: 'nav.foodLog', titleIsLogDate: true } satisfies RouteHandle },
              { path: '/kitchen', element: <Kitchen />, handle: { titleKey: 'nav.kitchen' } satisfies RouteHandle },
              { path: '/more', element: <More />, handle: { titleKey: 'nav.more' } satisfies RouteHandle },
            ],
          },
          { path: '/search', element: <Search /> },
          { path: '/quizz/:quizId', element: <QuizzPage /> },
          { path: '/tips', element: <Tips /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/food-log" replace /> },
])

export default function App() {
  return <RouterProvider router={router} />
}
