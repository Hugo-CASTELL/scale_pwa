import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router'
import { useAuth } from './lib/auth'
import { LoginScreen } from './pages/LoginScreen'
import Diary from './pages/Diary'

/** Layout for pages that need a user: sends signed-out visitors to /login, remembering where they were going. */
function RequireAuth() {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'loading') return null
  if (auth.status === 'signed-out') return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}

/** Layout for pages only for signed-out visitors: once signed in, go back where they came from. */
function GuestOnly() {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'loading') return null
  if (auth.status === 'signed-in') {
    const from = (location.state as { from?: Location } | null)?.from?.pathname ?? '/'
    return <Navigate to={from} replace />
  }
  return <Outlet />
}

const router = createBrowserRouter([
  {
    element: <GuestOnly />,
    children: [{ path: '/login', element: <LoginScreen /> }],
  },
  {
    element: <RequireAuth />,
    children: [{ path: '/', element: <Diary /> }],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

export default function App() {
  return <RouterProvider router={router} />
}
