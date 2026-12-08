import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import { FullPageLoader } from '../components/FullPageLoader'

export function PublicOnly() {
  const { session, loading } = useAuth()
  if (loading) return <FullPageLoader label="Loading..." />
  if (session) return <Navigate to="/app" replace />
  return <Outlet />
}
