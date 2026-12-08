import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { listNotifications, type NotificationRow } from '../lib/notifications'
import { supabase } from '../lib/supabase'

export function NotificationBell() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const notifications = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => listNotifications(user!.id),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  })

  useEffect(() => {
    if (!user) return
    const key = ['notifications', user.id] as const
    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const incoming = payload.new as NotificationRow
          queryClient.setQueryData<NotificationRow[]>(key, (current) => {
            if (!current) return current
            if (current.some((item) => item.id === incoming.id)) return current
            return [incoming, ...current].slice(0, 50)
          })
          void queryClient.invalidateQueries({ queryKey: key })
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [user, queryClient])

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
