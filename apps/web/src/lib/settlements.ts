import type { Database } from '@splitit/shared'
import { supabase } from './supabase'
import { getPublicProfiles, type PublicProfile } from './data'

export type SettlementRow = Database['public']['Tables']['settlements']['Row']
export type SettlementMethod = Database['public']['Enums']['settlement_method']
export type PaymentDetailsRow = Database['public']['Tables']['payment_details']['Row']

export type SettlementEntry = {
  settlement: SettlementRow
  from: PublicProfile | undefined
  to: PublicProfile | undefined
}

export async function listGroupSettlements(groupId: string): Promise<SettlementEntry[]> {
  const { data, error } = await supabase
    .from('settlements')
    .select('*')
    .eq('group_id', groupId)
    .order('settled_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) throw new Error(error.message)

  const rows = data ?? []
  const profiles = await getPublicProfiles(
    rows.flatMap((row) => [row.from_user_id, row.to_user_id]),
  )

  return rows.map((settlement) => ({
    settlement,
    from: profiles.get(settlement.from_user_id),
    to: profiles.get(settlement.to_user_id),
  }))
}

export async function getPaymentDetails(userId: string): Promise<PaymentDetailsRow | null> {
  const { data, error } = await supabase
    .from('payment_details')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data
}

export async function savePaymentDetails(upiId: string) {
  const { error } = await supabase.rpc('set_payment_details', {
    p_upi_id: upiId,
  })
  if (error) throw new Error(error.message)
}

export async function recordSettlement(input: {
  groupId: string | null
  fromUserId: string
  toUserId: string
  amountMinor: number
  method: SettlementMethod
  settledOn: string
  note?: string
  payerReference?: string
}) {
  const { data, error } = await supabase.rpc('record_settlement', {
    p_group: input.groupId as unknown as string,
    p_from: input.fromUserId,
    p_to: input.toUserId,
    p_amount: input.amountMinor,
    p_method: input.method,
    p_settled_on: input.settledOn,
    p_note: input.note ?? undefined,
    p_payer_reference: input.payerReference ?? undefined,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function confirmSettlement(settlementId: string) {
  const { error } = await supabase.rpc('confirm_settlement', {
    p_settlement: settlementId,
  })
  if (error) throw new Error(error.message)
}

export async function disputeSettlement(settlementId: string, reason: string) {
  const { error } = await supabase.rpc('dispute_settlement', {
    p_settlement: settlementId,
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
}

export async function voidSettlement(settlementId: string, reason: string) {
  const { error } = await supabase.rpc('void_settlement', {
    p_settlement: settlementId,
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
}
