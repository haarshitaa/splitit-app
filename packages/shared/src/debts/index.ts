import { allocateAcrossPayers } from '../split'

export type NetBalance = {
  userId: string
  netMinor: number
}

export type DebtTransfer = {
  fromUserId: string
  toUserId: string
  amountMinor: number
}

export class DebtValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DebtValidationError'
  }
}

export function simplifyDebts(balances: NetBalance[]): DebtTransfer[] {
  const total = balances.reduce((sum, balance) => sum + balance.netMinor, 0)
  if (total !== 0) {
    throw new DebtValidationError('Balances must net to zero before simplification.')
  }

  const debtors = balances
    .filter((balance) => balance.netMinor < 0)
    .map((balance) => ({ userId: balance.userId, amount: -balance.netMinor }))
    .sort((left, right) =>
      right.amount - left.amount || (left.userId < right.userId ? -1 : 1),
    )

  const creditors = balances
    .filter((balance) => balance.netMinor > 0)
    .map((balance) => ({ userId: balance.userId, amount: balance.netMinor }))
    .sort((left, right) =>
      right.amount - left.amount || (left.userId < right.userId ? -1 : 1),
    )

  const transfers: DebtTransfer[] = []
  let debtorIndex = 0
  let creditorIndex = 0

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex]
    const creditor = creditors[creditorIndex]
    const amount = Math.min(debtor.amount, creditor.amount)

    if (amount > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountMinor: amount,
      })
    }

    debtor.amount -= amount
    creditor.amount -= amount
    if (debtor.amount === 0) debtorIndex += 1
    if (creditor.amount === 0) creditorIndex += 1
  }

  if (transfers.some((transfer) => transfer.amountMinor <= 0)) {
    throw new DebtValidationError('Simplification produced a non-positive transfer.')
  }

  return transfers
}

export type BalanceExpense = {
  payers: { userId: string; amountMinor: number }[]
  participants: { userId: string; owedMinor: number }[]
}

export type BalanceSettlement = {
  fromUserId: string
  toUserId: string
  amountMinor: number
  voided?: boolean
}

export function computeFriendBalances(
  meId: string,
  expenses: BalanceExpense[],
  settlements: BalanceSettlement[],
): Record<string, number> {
  const net: Record<string, number> = {}

  function add(userId: string, amount: number) {
    if (userId === meId || amount === 0) return
    net[userId] = (net[userId] ?? 0) + amount
  }

  for (const expense of expenses) {
    if (expense.payers.length === 0) continue
    for (const participant of expense.participants) {
      if (participant.owedMinor <= 0) continue

      let allocations
      try {
        allocations = allocateAcrossPayers(participant.owedMinor, expense.payers)
      } catch {
        continue
      }

      for (const allocation of allocations) {
        if (allocation.amountMinor <= 0) continue
        if (participant.userId === meId) {
          add(allocation.userId, -allocation.amountMinor)
        } else if (allocation.userId === meId) {
          add(participant.userId, allocation.amountMinor)
        }
      }
    }
  }

  for (const settlement of settlements) {
    if (settlement.voided) continue
    if (settlement.fromUserId === meId) {
      add(settlement.toUserId, settlement.amountMinor)
    } else if (settlement.toUserId === meId) {
      add(settlement.fromUserId, -settlement.amountMinor)
    }
  }

  return net
}
