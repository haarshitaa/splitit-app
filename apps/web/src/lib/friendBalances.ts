import { computeFriendBalances, type BalanceExpense } from '@splitit/shared'
import { supabase } from './supabase'

export async function loadFriendBalances(meId: string): Promise<Record<string, number>> {
  const { data: memberships, error: membershipError } = await supabase
    .from('group_members')
    .select('group_id')
    .eq('user_id', meId)
    .is('left_at', null)

  if (membershipError) throw new Error(membershipError.message)

  const groupIds = [...new Set((memberships ?? []).map((row) => row.group_id))]

  const [myPayerRows, myParticipantRows] = await Promise.all([
    supabase.from('expense_payers').select('expense_id').eq('user_id', meId),
    supabase.from('expense_participants').select('expense_id').eq('user_id', meId),
  ])

  if (myPayerRows.error) throw new Error(myPayerRows.error.message)
  if (myParticipantRows.error) throw new Error(myParticipantRows.error.message)

  const involvedExpenseIds = [
    ...new Set([
      ...(myPayerRows.data ?? []).map((row) => row.expense_id),
      ...(myParticipantRows.data ?? []).map((row) => row.expense_id),
    ]),
  ]

  const [groupExpenses, friendExpenses, involvedExpenses] = await Promise.all([
    groupIds.length > 0
      ? supabase
          .from('expenses')
          .select('*')
          .in('group_id', groupIds)
          .is('deleted_at', null)
      : Promise.resolve({ data: [], error: null } as const),
    supabase.from('expenses').select('*').is('group_id', null).is('deleted_at', null),
    involvedExpenseIds.length > 0
      ? supabase
          .from('expenses')
          .select('*')
          .in('id', involvedExpenseIds)
          .is('deleted_at', null)
      : Promise.resolve({ data: [], error: null } as const),
  ])

  if (groupExpenses.error) throw new Error(groupExpenses.error.message)
  if (friendExpenses.error) throw new Error(friendExpenses.error.message)
  if (involvedExpenses.error) throw new Error(involvedExpenses.error.message)

  const unique = new Map<string, { id: string }>()
  for (const expense of [
    ...(groupExpenses.data ?? []),
    ...(friendExpenses.data ?? []),
    ...(involvedExpenses.data ?? []),
  ]) {
    unique.set(expense.id, expense)
  }
  const expenseIds = [...unique.keys()]

  if (expenseIds.length === 0) return {}

  const [payers, participants, settlements] = await Promise.all([
    supabase.from('expense_payers').select('*').in('expense_id', expenseIds),
    supabase.from('expense_participants').select('*').in('expense_id', expenseIds),
    supabase.from('settlements').select('*').is('voided_at', null),
  ])

  if (payers.error) throw new Error(payers.error.message)
  if (participants.error) throw new Error(participants.error.message)
  if (settlements.error) throw new Error(settlements.error.message)

  const expenses: BalanceExpense[] = expenseIds.map((expenseId) => ({
    payers: (payers.data ?? [])
      .filter((payer) => payer.expense_id === expenseId)
      .map((payer) => ({ userId: payer.user_id, amountMinor: payer.amount_minor })),
    participants: (participants.data ?? [])
      .filter((participant) => participant.expense_id === expenseId)
      .map((participant) => ({
        userId: participant.user_id,
        owedMinor: participant.owed_minor,
      })),
  }))

  const settlementRows = (settlements.data ?? []).map((settlement) => ({
    fromUserId: settlement.from_user_id,
    toUserId: settlement.to_user_id,
    amountMinor: settlement.amount_minor,
    voided: Boolean(settlement.voided_at),
  }))

  return computeFriendBalances(meId, expenses, settlementRows)
}
