import type { Database } from '@splitit/shared'
import { supabase } from './supabase'

export type GroupSummary = Database['public']['Functions']['get_my_group_summaries']['Returns'][number]
export type GroupRow = Database['public']['Tables']['groups']['Row']
export type GroupMemberRow = Database['public']['Tables']['group_members']['Row']
export type FriendshipRow = Database['public']['Tables']['friendships']['Row']
export type PublicProfile = Database['public']['Views']['public_profiles']['Row']
export type SearchedUser = Database['public']['Functions']['search_users']['Returns'][number]
export type GroupBalance = Database['public']['Functions']['get_group_balances']['Returns'][number]
export type InvitePreview = Database['public']['Functions']['get_invite_preview']['Returns'][number]

export type FriendEntry = {
  friendship: FriendshipRow
  profile: PublicProfile
}

export type FriendsData = {
  friends: FriendEntry[]
  incoming: FriendEntry[]
  outgoing: FriendEntry[]
  profiles: Map<string, PublicProfile>
}

export type GroupDetail = {
  group: GroupRow
  members: GroupMemberRow[]
  profiles: Map<string, PublicProfile>
  balances: GroupBalance[]
}

export async function listGroups(): Promise<GroupSummary[]> {
  const { data, error } = await supabase.rpc('get_my_group_summaries')
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getGroupDetail(groupId: string): Promise<GroupDetail> {
  const { data: group, error: groupError } = await supabase
    .from('groups')
    .select('*')
    .eq('id', groupId)
    .maybeSingle()

  if (groupError) throw new Error(groupError.message)
  if (!group) throw new Error('Group not found')

  const { data: members, error: memberError } = await supabase
    .from('group_members')
    .select('*')
    .eq('group_id', groupId)
    .is('left_at', null)

  if (memberError) throw new Error(memberError.message)

  const memberRows = members ?? []
  const ids = memberRows.map((member) => member.user_id)
  const profiles = await getPublicProfiles(ids)

  const { data: balances, error: balanceError } = await supabase.rpc(
    'get_group_balances',
    { p_group: groupId },
  )
  if (balanceError) throw new Error(balanceError.message)

  return {
    group,
    members: memberRows,
    profiles,
    balances: balances ?? [],
  }
}

export async function getPublicProfiles(ids: string[]): Promise<Map<string, PublicProfile>> {
  const unique = [...new Set(ids)].filter(Boolean)
  if (unique.length === 0) return new Map()

  const { data, error } = await supabase
    .from('public_profiles')
    .select('*')
    .in('id', unique)

  if (error) throw new Error(error.message)
  return new Map((data ?? []).map((profile) => [profile.id, profile]))
}

export async function createGroup(input: {
  name: string
  description?: string
  category: Database['public']['Enums']['group_category']
  memberIds: string[]
}): Promise<string> {
  const { data, error } = await supabase.rpc('create_group', {
    p_name: input.name,
    p_description: input.description ?? undefined,
    p_category: input.category,
    p_member_ids: input.memberIds,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function createGroupInvite(groupId: string) {
  const { data, error } = await supabase.rpc('create_group_invite', {
    p_group: groupId,
  })
  if (error) throw new Error(error.message)
  const invite = data?.[0]
  if (!invite) throw new Error('Could not create an invite')
  return invite
}

export async function acceptGroupInvite(token: string) {
  const { data, error } = await supabase.rpc('accept_group_invite', {
    p_token: token,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function addGroupMembers(groupId: string, userIds: string[]) {
  const { data, error } = await supabase.rpc('add_group_members', {
    p_group: groupId,
    p_user_ids: userIds,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function leaveGroup(groupId: string) {
  const { error } = await supabase.rpc('leave_group', { p_group: groupId })
  if (error) throw new Error(error.message)
}

export async function removeGroupMember(groupId: string, userId: string) {
  const { error } = await supabase.rpc('remove_group_member', {
    p_group: groupId,
    p_user: userId,
  })
  if (error) throw new Error(error.message)
}

export async function updateGroup(
  groupId: string,
  patch: {
    name?: string
    description?: string
    category?: Database['public']['Enums']['group_category']
    simplify?: boolean
  },
) {
  const { error } = await supabase.rpc('update_group', {
    p_group: groupId,
    p_name: patch.name ?? undefined,
    p_description: patch.description ?? undefined,
    p_category: patch.category ?? undefined,
    p_simplify: patch.simplify ?? undefined,
  })
  if (error) throw new Error(error.message)
}

export async function getInvitePreview(token: string): Promise<InvitePreview> {
  const { data, error } = await supabase.rpc('get_invite_preview', {
    p_token: token,
  })
  if (error) throw new Error(error.message)
  const preview = data?.[0]
  if (!preview) throw new Error('This invitation is invalid or has expired.')
  return preview
}

export async function searchUsers(query: string): Promise<SearchedUser[]> {
  const { data, error } = await supabase.rpc('search_users', { p_query: query })
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function loadFriendsData(userId: string): Promise<FriendsData> {
  const { data, error } = await supabase
    .from('friendships')
    .select('*')
    .in('status', ['accepted', 'pending'])
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  const rows = data ?? []
  const otherIds = rows.map((row) =>
    row.requester_id === userId ? row.addressee_id : row.requester_id,
  )
  const profiles = await getPublicProfiles(otherIds)

  const withProfile = (row: FriendshipRow): FriendEntry | null => {
    const otherId = row.requester_id === userId ? row.addressee_id : row.requester_id
    const profile = profiles.get(otherId)
    return profile ? { friendship: row, profile } : null
  }

  const friends = rows
    .filter((row) => row.status === 'accepted')
    .map(withProfile)
    .filter((entry): entry is FriendEntry => Boolean(entry))

  const incoming = rows
    .filter((row) => row.status === 'pending' && row.addressee_id === userId)
    .map(withProfile)
    .filter((entry): entry is FriendEntry => Boolean(entry))

  const outgoing = rows
    .filter((row) => row.status === 'pending' && row.requester_id === userId)
    .map(withProfile)
    .filter((entry): entry is FriendEntry => Boolean(entry))

  return { friends, incoming, outgoing, profiles }
}

export async function sendFriendRequest(requesterId: string, addresseeId: string) {
  const { error } = await supabase.from('friendships').insert({
    requester_id: requesterId,
    addressee_id: addresseeId,
    status: 'pending',
  })
  if (error) {
    if (error.code === '23505') {
      throw new Error('A request already exists for this person.')
    }
    throw new Error(error.message)
  }
}

export async function respondFriendRequest(
  friendshipId: string,
  action: 'accepted' | 'rejected',
) {
  const { error } = await supabase
    .from('friendships')
    .update({ status: action, responded_at: new Date().toISOString() })
    .eq('id', friendshipId)
  if (error) throw new Error(error.message)
}

export async function cancelFriendRequest(friendshipId: string) {
  const { error } = await supabase
    .from('friendships')
    .update({ status: 'cancelled', responded_at: new Date().toISOString() })
    .eq('id', friendshipId)
  if (error) throw new Error(error.message)
}

export async function removeFriend(otherUserId: string) {
  const { error } = await supabase.rpc('remove_friend', { p_other: otherUserId })
  if (error) throw new Error(error.message)
}
