import type { Database } from '@splitit/shared'
import { supabase } from './supabase'

export type NotificationRow = Database['public']['Tables']['notifications']['Row']

export async function listNotifications(meId: string): Promise<NotificationRow[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', meId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function markNotificationRead(notificationId: string) {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .is('read_at', null)
  if (error) throw new Error(error.message)
}

export async function markAllNotificationsRead(meId: string) {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', meId)
    .is('read_at', null)
  if (error) throw new Error(error.message)
}
