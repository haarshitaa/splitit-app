import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { EmptyState } from '../components/EmptyState'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRow,
} from '../lib/notifications'
import { formatDate } from '../lib/format'

type NotificationData = {
  expense_id?: string
  group_id?: string | null
  settlement_id?: string
  other_user_id?: string
  friendship_id?: string
}

function notificationLink(notification: NotificationRow): string | null {
  const data = (notification.data ?? {}) as NotificationData
  if (data.expense_id) return `/app/expenses/${data.expense_id}`
  if (data.settlement_id) {
    if (data.other_user_id) return `/app/friends/${data.other_user_id}`
    if (data.group_id) return `/app/groups/${data.group_id}`
  }
  if (data.group_id) return `/app/groups/${data.group_id}`
  if (data.friendship_id) return '/app/friends'
  return null
}

export function NotificationsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const notifications = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => listNotifications(user!.id),
    enabled: Boolean(user),
  })

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] })
  }

  const readMutation = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: refresh,
  })
  const readAllMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(user!.id),
    onSuccess: refresh,
  })

  const unread = (notifications.data ?? []).filter((item) => !item.read_at).length

  return (
    <div className="page page-narrow">
      <header className="page-header">
        <div>
          <p className="eyebrow">Notifications</p>
          <h1>Your alerts</h1>
          <p className="muted">Activity involving you across groups and friends.</p>
        </div>
        {unread > 0 ? (
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => readAllMutation.mutate()}
            disabled={readAllMutation.isPending}
          >
            {readAllMutation.isPending ? 'Marking...' : 'Mark all read'}
          </button>
        ) : null}
      </header>

      {notifications.isLoading ? (
        <p className="muted">Loading notifications...</p>
      ) : notifications.isError ? (
        <p className="alert alert-error">Could not load notifications.</p>
      ) : notifications.data && notifications.data.length > 0 ? (
        <section className="card">
          <ul className="list">
            {notifications.data.map((notification) => {
              const href = notificationLink(notification)
              const content = (
                <>
                  <div className="list-row-main">
                    <strong>{notification.title}</strong>
                    {notification.body ? (
                      <span className="muted small">{notification.body}</span>
                    ) : null}
                  </div>
                  <span className="muted small">
                    {formatDate(notification.created_at)}
                  </span>
                  {!notification.read_at ? <span className="unread-dot" /> : null}
                </>
              )

              return (
                <li
                  key={notification.id}
                  className={`list-row notification-row${notification.read_at ? '' : ' unread'}`}
                  onClick={() => {
                    if (!notification.read_at) readMutation.mutate(notification.id)
                  }}
                >
                  {href ? (
                    <Link to={href} className="notification-link">
                      {content}
                    </Link>
                  ) : (
                    <div className="notification-link">{content}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ) : (
        <EmptyState
          title="No notifications yet"
          description="Expenses, payments, friend requests and group changes will appear here."
        />
      )}
    </div>
  )
}
