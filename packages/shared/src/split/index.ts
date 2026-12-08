export type SplitMethod = 'equal' | 'exact' | 'percent' | 'shares'

export type SplitParticipantInput = {
  userId: string
  owedMinor?: number
  percentBp?: number
  shareUnits?: number
}

export type SplitInput = {
  amountMinor: number
  method: SplitMethod
  participants: SplitParticipantInput[]
}

export type SplitAllocation = {
  userId: string
  owedMinor: number
}

export type PayerInput = {
  userId: string
  amountMinor: number
}

export class SplitValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SplitValidationError'
  }
}

function assertAmount(amountMinor: number) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new SplitValidationError('Amount must be a positive integer in paise.')
  }
  if (amountMinor > 1_000_000_000) {
    throw new SplitValidationError('Amount is above the supported limit.')
  }
}

function assertParticipants(participants: SplitParticipantInput[]) {
  if (participants.length === 0) {
    throw new SplitValidationError('At least one participant is required.')
  }
  const seen = new Set<string>()
  for (const participant of participants) {
    if (!participant.userId) {
      throw new SplitValidationError('Every participant needs a user id.')
    }
    if (seen.has(participant.userId)) {
      throw new SplitValidationError('A participant can only appear once.')
    }
    seen.add(participant.userId)
  }
}

function allocateByWeights(
  amountMinor: number,
  weights: { userId: string; weight: bigint }[],
): SplitAllocation[] {
  const total = BigInt(amountMinor)
  const weightSum = weights.reduce((sum, row) => sum + row.weight, 0n)
  if (weightSum <= 0n) {
    throw new SplitValidationError('Weights must add up to more than zero.')
  }

  const rows = weights.map(({ userId, weight }) => {
    const numerator = total * weight
    return {
      userId,
      base: numerator / weightSum,
      remainder: numerator % weightSum,
    }
  })

  const baseSum = rows.reduce((sum, row) => sum + row.base, 0n)
  let leftover = Number(total - baseSum)

  const ordered = [...rows].sort((left, right) => {
    if (left.remainder === right.remainder) {
      return left.userId < right.userId ? -1 : left.userId > right.userId ? 1 : 0
    }
    return left.remainder > right.remainder ? -1 : 1
  })

  const extra = new Set(ordered.slice(0, leftover).map((row) => row.userId))

  return rows.map((row) => ({
    userId: row.userId,
    owedMinor: Number(row.base) + (extra.has(row.userId) ? 1 : 0),
  }))
}

export function computeSplit(input: SplitInput): SplitAllocation[] {
  assertAmount(input.amountMinor)
  assertParticipants(input.participants)

  if (input.method === 'exact') {
    let total = 0
    const result = input.participants.map((participant) => {
      const owed = participant.owedMinor
      if (!Number.isSafeInteger(owed) || (owed ?? 0) < 0) {
        throw new SplitValidationError('Every participant needs a valid exact amount.')
      }
      total += owed as number
      return { userId: participant.userId, owedMinor: owed as number }
    })
    if (total !== input.amountMinor) {
      throw new SplitValidationError('Exact amounts must add up to the total.')
    }
    return result
  }

  if (input.method === 'equal') {
    return allocateByWeights(
      input.amountMinor,
      input.participants.map((participant) => ({ userId: participant.userId, weight: 1n })),
    )
  }

  if (input.method === 'percent') {
    let totalBp = 0
    const weights = input.participants.map((participant) => {
      const bp = participant.percentBp
      if (!Number.isSafeInteger(bp) || (bp ?? -1) < 0 || (bp as number) > 10_000) {
        throw new SplitValidationError('Every participant needs a percentage from 0 to 100.')
      }
      totalBp += bp as number
      return { userId: participant.userId, weight: BigInt(bp as number) }
    })
    if (totalBp !== 10_000) {
      throw new SplitValidationError('Percentages must add up to exactly 100%.')
    }
    return allocateByWeights(input.amountMinor, weights)
  }

  const weights = input.participants.map((participant) => {
    const units = participant.shareUnits
    if (!Number.isFinite(units) || (units ?? 0) <= 0) {
      throw new SplitValidationError('Every participant needs a positive share.')
    }
    const microShares = BigInt(Math.round((units as number) * 1_000_000))
    if (microShares <= 0n) {
      throw new SplitValidationError('Shares are too small.')
    }
    return { userId: participant.userId, weight: microShares }
  })

  return allocateByWeights(input.amountMinor, weights)
}

export function allocateAcrossPayers(
  owedMinor: number,
  payers: PayerInput[],
): { userId: string; amountMinor: number }[] {
  if (owedMinor < 0 || !Number.isSafeInteger(owedMinor)) {
    throw new SplitValidationError('Owed amount must be a non-negative integer.')
  }
  if (payers.length === 0) {
    throw new SplitValidationError('At least one payer is required.')
  }
  if (payers.some((payer) => !Number.isSafeInteger(payer.amountMinor) || payer.amountMinor < 0)) {
    throw new SplitValidationError('Payer amounts must be non-negative integers.')
  }

  if (owedMinor === 0) {
    return payers.map((payer) => ({ userId: payer.userId, amountMinor: 0 }))
  }

  const totalPaid = payers.reduce((sum, payer) => sum + payer.amountMinor, 0)
  if (totalPaid <= 0) {
    throw new SplitValidationError('Payer amounts must add up to more than zero.')
  }

  const weights = payers.map((payer) => ({
    userId: payer.userId,
    weight: BigInt(payer.amountMinor),
  }))

  return allocateByWeights(owedMinor, weights).map((allocation) => ({
    userId: allocation.userId,
    amountMinor: allocation.owedMinor,
  }))
}

export function sumAllocations(allocations: { owedMinor: number }[]): number {
  return allocations.reduce((sum, allocation) => sum + allocation.owedMinor, 0)
}
