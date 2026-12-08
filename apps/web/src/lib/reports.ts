import type { Database } from '@splitit/shared'
import { supabase } from './supabase'

export type DashboardSummary = Database['public']['Functions']['get_dashboard_summary']['Returns'][number]
export type CategoryReportRow = Database['public']['Functions']['get_group_category_report']['Returns'][number]
export type MemberReportRow = Database['public']['Functions']['get_group_member_report']['Returns'][number]

export function monthRange(): { from: string; to: string } {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return { from: `${year}-${month}-01`, to: `${year}-${month}-${day}` }
}

export async function getDashboardSummary(
  from: string,
  to: string,
): Promise<DashboardSummary | null> {
  const { data, error } = await supabase.rpc('get_dashboard_summary', {
    p_from: from,
    p_to: to,
  })
  if (error) throw new Error(error.message)
  return data?.[0] ?? null
}

export async function getGroupCategoryReport(
  groupId: string,
  from: string,
  to: string,
): Promise<CategoryReportRow[]> {
  const { data, error } = await supabase.rpc('get_group_category_report', {
    p_group: groupId,
    p_from: from,
    p_to: to,
  })
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getGroupMemberReport(
  groupId: string,
  from: string,
  to: string,
): Promise<MemberReportRow[]> {
  const { data, error } = await supabase.rpc('get_group_member_report', {
    p_group: groupId,
    p_from: from,
    p_to: to,
  })
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getGroupName(groupId: string): Promise<string> {
  const { data, error } = await supabase
    .from('groups')
    .select('name')
    .eq('id', groupId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('Group not found')
  return data.name
}
