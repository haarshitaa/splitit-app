import { describe, expect, it } from 'vitest'
import {
  allocateAcrossPayers,
  computeSplit,
  SplitValidationError,
  sumAllocations,
  type SplitInput,
} from './index'

function byUser(input: SplitInput) {
  return Object.fromEntries(computeSplit(input).map((row) => [row.userId, row.owedMinor]))
}

describe('computeSplit', () => {
  it('splits equally with a deterministic remainder', () => {
    const result = byUser({
      amountMinor: 100,
      method: 'equal',
      participants: [{ userId: 'u3' }, { userId: 'u1' }, { userId: 'u2' }],
    })
    expect(result).toEqual({ u1: 34, u2: 33, u3: 33 })
  })

  it('is permutation stable', () => {
    const first = byUser({
      amountMinor: 1000,
      method: 'equal',
      participants: [{ userId: 'u1' }, { userId: 'u2' }, { userId: 'u3' }],
    })
    const second = byUser({
      amountMinor: 1000,
      method: 'equal',
      participants: [{ userId: 'u3' }, { userId: 'u1' }, { userId: 'u2' }],
    })
    expect(first).toEqual(second)
  })

  it('splits exact amounts', () => {
    expect(
      byUser({
        amountMinor: 1200,
        method: 'exact',
        participants: [
          { userId: 'a', owedMinor: 300 },
          { userId: 'b', owedMinor: 900 },
        ],
      }),
    ).toEqual({ a: 300, b: 900 })
  })

  it('rejects exact amounts that do not sum', () => {
    expect(() =>
      computeSplit({
        amountMinor: 1000,
        method: 'exact',
        participants: [{ userId: 'a', owedMinor: 1000 }, { userId: 'b', owedMinor: 1 }],
      }),
    ).toThrow(SplitValidationError)
  })

  it('splits percentages with largest remainder', () => {
    const result = byUser({
      amountMinor: 1000,
      method: 'percent',
      participants: [
        { userId: 'u1', percentBp: 3333 },
        { userId: 'u2', percentBp: 3333 },
        { userId: 'u3', percentBp: 3334 },
      ],
    })
    expect(result).toEqual({ u1: 333, u2: 333, u3: 334 })
    expect(sumAllocations(Object.entries(result).map(([, owedMinor]) => ({ owedMinor })))).toBe(1000)
  })

  it('rejects percentages that do not total 100%', () => {
    expect(() =>
      computeSplit({
        amountMinor: 1000,
        method: 'percent',
        participants: [
          { userId: 'u1', percentBp: 5000 },
          { userId: 'u2', percentBp: 4999 },
        ],
      }),
    ).toThrow(SplitValidationError)
  })

  it('splits shares with weights', () => {
    expect(
      byUser({
        amountMinor: 1000,
        method: 'shares',
        participants: [
          { userId: 'u1', shareUnits: 2 },
          { userId: 'u2', shareUnits: 1 },
          { userId: 'u3', shareUnits: 1 },
        ],
      }),
    ).toEqual({ u1: 500, u2: 250, u3: 250 })
  })

  it('supports fractional shares', () => {
    expect(
      byUser({
        amountMinor: 100,
        method: 'shares',
        participants: [
          { userId: 'u1', shareUnits: 0.5 },
          { userId: 'u2', shareUnits: 0.5 },
          { userId: 'u3', shareUnits: 1 },
        ],
      }),
    ).toEqual({ u1: 25, u2: 25, u3: 50 })
  })

  it('keeps totals exact for randomised inputs', () => {
    let seed = 42
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed
    }

    for (let run = 0; run < 500; run += 1) {
      const amount = (next() % 100000) + 1
      const count = (next() % 8) + 1
      const participants = Array.from({ length: count }, (_, index) => ({
        userId: `user-${index}`,
        shareUnits: (next() % 9) + 1,
      }))
      const allocations = computeSplit({ amountMinor: amount, method: 'shares', participants })
      expect(sumAllocations(allocations)).toBe(amount)
      expect(allocations.every((row) => row.owedMinor >= 0)).toBe(true)
    }
  })
})

describe('allocateAcrossPayers', () => {
  it('attributes a participant obligation across payers', () => {
    expect(
      allocateAcrossPayers(2000, [
        { userId: 'a', amountMinor: 6000 },
        { userId: 'b', amountMinor: 4000 },
      ]),
    ).toEqual([
      { userId: 'a', amountMinor: 1200 },
      { userId: 'b', amountMinor: 800 },
    ])
  })

  it('returns zeroes for a zero obligation', () => {
    expect(
      allocateAcrossPayers(0, [
        { userId: 'a', amountMinor: 100 },
        { userId: 'b', amountMinor: 100 },
      ]),
    ).toEqual([
      { userId: 'a', amountMinor: 0 },
      { userId: 'b', amountMinor: 0 },
    ])
  })
})
