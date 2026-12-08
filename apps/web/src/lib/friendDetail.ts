import { getPublicProfiles, type PublicProfile } from './data'
import { loadFriendBalances } from './friendBalances'
import { supabase } from './supabase'
import type { ExpenseListItem, ExpenseRow } from './expenses'
import type { SettlementEntry } from './settlements'

export async function getFriendProfile(friendId: string): Promise<PublicProfile> {
  const { data, error } = await supabase
    .from('public_profiles')
    .select('*')
    .eq('id', friendId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('This person is not an accepted friend.')
  return data
}

export async function listDirectExpensesBetween(
  meId: string,
  friendId: string,
): Promise<ExpenseListItem[]> {
  const { data: expenses, error } = await supabase
    .from('expenses')
    .select('*')
    .is('group_id', null)
    .is('deleted_at', null)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)
  const rows: ExpenseRow[] = expenses ?? []
  if (rows.length === 0) return []

  const ids = rows.map((row) => row.id)
  const [payersResult, participantsResult] = await Promise.all([
    supabase.from('expense_payers').select('*').in('expense_id', ids),
    supabase.from('expense_participants').select('*').in('expense_id', ids),
  ])

  if (payersResult.error) throw new Error(payersResult.error.message)
  if (participantsResult.error) throw new Error(participantsResult.error.message)

  const payers = payersResult.data ?? []
  const participants = participantsResult.data ?? []

  const involved = new Set<string>()
  for (const expense of rows) {
    for (const payer of payers) {
      if (payer.expense_id === expense.id) involved.add(payer.user_id)
    }
    for (const participant of participants) {
      if (participant.expense_id === expense.id) involved.add(participant.user_id)
    }
    involved.delete(expense.id)
  }

  const shared = rows.filter((expense) => {
    const users = new Set<string>()
    for (const payer of payers) {
      if (payer.expense_id === expense.id) users.add(payer.user_id)
    }
    for (const participant of participants) {
      if (participant.expense_id === expense.id) users.add(participant.user_id)
    }
    return users.has(meId) && users.has(friendId)
  })

  if (shared.length === 0) return []

  const profiles = await getPublicProfiles(
    payers
      .filter((payer) => shared.some((expense) => expense.id === payer.expense_id))
      .map((payer) => payer.user_id),
  )

  return shared.map((expense) => ({
    expense,
    payers: payers.filter((payer) => payer.expense_id === expense.id),
    profiles,
  }))
}

export async function listFriendSettlements(
  meId: string,
  friendId: string,
): Promise<SettlementEntry[]> {
  const { data, error } = await supabase
    .from('settlements')
    .select('*')
    .is('group_id', null)
    .order('settled_on', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  const rows = (data ?? []).filter(
    (row) =>
      (row.from_user_id === meId && row.to_user_id === friendId) ||
      (row.from_user_id === friendId && row.to_user_id === meId),
  )

  const profiles = await getPublicProfiles(
    rows.flatMap((row) => [row.from_user_id, row.to_user_id]),
  )

  return rows.map((settlement) => ({
    settlement,
    from: profiles.get(settlement.from_user_id),
    to: profiles.get(settlement.to_user_id),
  }))
}

export type FriendDetailData = {
  friend: PublicProfile
  balanceMinor: number
  expenses: ExpenseListItem[]
  settlements: SettlementEntry[]
}

export async function loadFriendDetail(
  meId: string,
  friendId: string,
): Promise<FriendDetailData> {
  const [friend, balances, expenses, settlements] = await Promise.all([
    getFriendProfile(friendId),
    loadFriendBalances(meId),
    listDirectExpensesBetween(meId, friendId),
    listFriendSettlements(meId, friendId),
  ])

  return {
    friend,
    balanceMinor: balances[friendId] ?? 0,
    expenses,
    settlements,
  }
}
