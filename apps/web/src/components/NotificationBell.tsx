import { useQuery } from '@tanstack/react-query'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { listNotifications } from '../lib/notifications'

export function NotificationBell() {
  const { user } = useAuth()
  const notifications = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => listNotifications(user!.id),
    enabled: Boolean(user),
    refetchInterval: 30_000,
  })

  const unread = (notifications.data ?? []).filter((item) => !item.read_at).length

  return (
    <NavLink
      to="/app/notifications"
      className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
    >
      Alerts
      {unread > 0 ? <span className="nav-badge">{unread > 99 ? '99+' : unread}</span> : null}
    </NavLink>
  )
}
