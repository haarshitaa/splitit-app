import type { Database, Json, SplitMethod } from '@splitit/shared'
import { supabase } from './supabase'
import { getPublicProfiles, type PublicProfile } from './data'

export type ExpenseRow = Database['public']['Tables']['expenses']['Row']
export type ExpensePayerRow = Database['public']['Tables']['expense_payers']['Row']
export type ExpenseParticipantRow = Database['public']['Tables']['expense_participants']['Row']
export type CategoryRow = Database['public']['Tables']['expense_categories']['Row']
export type ExpenseHistoryRow = Database['public']['Functions']['get_expense_history']['Returns'][number]

export type ExpensePayload = {
  group_id: string | null
  description: string
  notes?: string
  category_id: string
  amount_minor: number
  currency: 'INR'
  split_method: SplitMethod
  expense_date: string
  payers: { user_id: string; amount_minor: number }[]
  participants: {
    user_id: string
    owed_minor: number
    percent_bp?: number
    share_units?: number
  }[]
}

export type ExpenseDetail = {
  expense: ExpenseRow
  payers: ExpensePayerRow[]
  participants: ExpenseParticipantRow[]
  profiles: Map<string, PublicProfile>
  category: CategoryRow | null
}

export type ExpenseListItem = {
  expense: ExpenseRow
  payers: ExpensePayerRow[]
  profiles: Map<string, PublicProfile>
}

export async function listExpenseCategories(): Promise<CategoryRow[]> {
  const { data, error } = await supabase
    .from('expense_categories')
    .select('*')
    .order('sort_order')
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function listGroupExpenses(groupId: string): Promise<ExpenseListItem[]> {
  const { data: expenses, error } = await supabase
    .from('expenses')
    .select('*')
    .eq('group_id', groupId)
    .is('deleted_at', null)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) throw new Error(error.message)

  const rows = expenses ?? []
  if (rows.length === 0) return []

  const { data: payers, error: payerError } = await supabase
    .from('expense_payers')
    .select('*')
    .in('expense_id', rows.map((row) => row.id))

  if (payerError) throw new Error(payerError.message)

  const payerRows = payers ?? []
  const profiles = await getPublicProfiles(payerRows.map((payer) => payer.user_id))

  return rows.map((expense) => ({
    expense,
    payers: payerRows.filter((payer) => payer.expense_id === expense.id),
    profiles,
  }))
}

export async function getExpenseDetail(expenseId: string): Promise<ExpenseDetail> {
  const { data: expense, error } = await supabase
    .from('expenses')
    .select('*')
    .eq('id', expenseId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!expense) throw new Error('Expense not found')

  const [{ data: payers, error: payerError }, { data: participants, error: participantError }] =
    await Promise.all([
      supabase.from('expense_payers').select('*').eq('expense_id', expenseId),
      supabase.from('expense_participants').select('*').eq('expense_id', expenseId),
    ])

  if (payerError) throw new Error(payerError.message)
  if (participantError) throw new Error(participantError.message)

  const [profiles, categoryResult] = await Promise.all([
    getPublicProfiles([
      ...(payers ?? []).map((payer) => payer.user_id),
      ...(participants ?? []).map((participant) => participant.user_id),
      expense.created_by,
    ]),
    supabase.from('expense_categories').select('*').eq('id', expense.category_id).maybeSingle(),
  ])

  if (categoryResult.error) throw new Error(categoryResult.error.message)

  return {
    expense,
    payers: payers ?? [],
    participants: participants ?? [],
    profiles,
    category: categoryResult.data ?? null,
  }
}

export async function createExpense(
  payload: ExpensePayload,
  clientRequestId?: string,
): Promise<string> {
  const { data, error } = await supabase.rpc('create_expense', {
    p_payload: payload as unknown as Json,
    p_client_request_id: clientRequestId ?? undefined,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function updateExpense(
  expenseId: string,
  payload: ExpensePayload,
  expectedVersion: number,
) {
  const { error } = await supabase.rpc('update_expense', {
    p_expense: expenseId,
    p_payload: payload as unknown as Json,
    p_expected_version: expectedVersion,
  })
  if (error) throw new Error(error.message)
}

export async function deleteExpense(expenseId: string, expectedVersion: number) {
  const { error } = await supabase.rpc('delete_expense', {
    p_expense: expenseId,
    p_expected_version: expectedVersion,
  })
  if (error) throw new Error(error.message)
}

export async function getExpenseHistory(expenseId: string): Promise<ExpenseHistoryRow[]> {
  const { data, error } = await supabase.rpc('get_expense_history', {
    p_expense: expenseId,
  })
  if (error) throw new Error(error.message)
  return data ?? []
}
