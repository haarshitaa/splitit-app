import { describe, expect, it } from 'vitest'
import {
  computeFriendBalances,
  DebtValidationError,
  simplifyDebts,
} from './index'

describe('simplifyDebts', () => {
  it('reduces two creditors to two transfers', () => {
    expect(
      simplifyDebts([
        { userId: 'a', netMinor: 500 },
        { userId: 'b', netMinor: -200 },
        { userId: 'c', netMinor: -300 },
      ]),
    ).toEqual([
      { fromUserId: 'c', toUserId: 'a', amountMinor: 300 },
      { fromUserId: 'b', toUserId: 'a', amountMinor: 200 },
    ])
  })

  it('returns nothing when everyone is settled', () => {
    expect(
      simplifyDebts([
        { userId: 'a', netMinor: 0 },
        { userId: 'b', netMinor: 0 },
      ]),
    ).toEqual([])
  })

  it('preserves every net and uses at most n-1 transfers', () => {
    const balances = [
      { userId: 'a', netMinor: 900 },
      { userId: 'b', netMinor: 100 },
      { userId: 'c', netMinor: -400 },
      { userId: 'd', netMinor: -600 },
    ]
    const transfers = simplifyDebts(balances)
    expect(transfers.length).toBeLessThanOrEqual(balances.length - 1)

    const net = new Map(balances.map((balance) => [balance.userId, balance.netMinor]))
    for (const transfer of transfers) {
      net.set(transfer.fromUserId, (net.get(transfer.fromUserId) ?? 0) + transfer.amountMinor)
      net.set(transfer.toUserId, (net.get(transfer.toUserId) ?? 0) - transfer.amountMinor)
    }
    for (const value of net.values()) expect(value).toBe(0)
  })

  it('rejects non-zero sums', () => {
    expect(() => simplifyDebts([{ userId: 'a', netMinor: 1 }])).toThrow(
      DebtValidationError,
    )
  })

  it('is deterministic under shuffled input', () => {
    const first = simplifyDebts([
      { userId: 'c', netMinor: -300 },
      { userId: 'a', netMinor: 500 },
      { userId: 'b', netMinor: -200 },
    ])
    const second = simplifyDebts([
      { userId: 'a', netMinor: 500 },
      { userId: 'b', netMinor: -200 },
      { userId: 'c', netMinor: -300 },
    ])
    expect(first).toEqual(second)
  })
})

describe('computeFriendBalances', () => {
  it('credits a direct expense paid by me', () => {
    const net = computeFriendBalances(
      'me',
      [
        {
          payers: [{ userId: 'me', amountMinor: 1000 }],
          participants: [
            { userId: 'me', owedMinor: 500 },
            { userId: 'friend', owedMinor: 500 },
          ],
        },
      ],
      [],
    )
    expect(net.friend).toBe(500)
  })

  it('debits an expense paid by the friend', () => {
    const net = computeFriendBalances(
      'me',
      [
        {
          payers: [{ userId: 'friend', amountMinor: 1000 }],
          participants: [
            { userId: 'me', owedMinor: 700 },
            { userId: 'friend', owedMinor: 300 },
          ],
        },
      ],
      [],
    )
    expect(net.friend).toBe(-700)
  })

  it('allocates a participant obligation across multiple payers', () => {
    const net = computeFriendBalances(
      'me',
      [
        {
          payers: [
            { userId: 'me', amountMinor: 600 },
            { userId: 'friend', amountMinor: 400 },
          ],
          participants: [
            { userId: 'third', owedMinor: 1000 },
          ],
        },
      ],
      [],
    )
    expect(net.third).toBe(600)
  })

  it('applies settlements in the right direction', () => {
    const net = computeFriendBalances(
      'me',
      [
        {
          payers: [{ userId: 'me', amountMinor: 1000 }],
          participants: [
            { userId: 'me', owedMinor: 500 },
            { userId: 'friend', owedMinor: 500 },
          ],
        },
      ],
      [{ fromUserId: 'friend', toUserId: 'me', amountMinor: 200 }],
    )
    expect(net.friend).toBe(300)
  })

  it('ignores voided settlements', () => {
    const net = computeFriendBalances(
      'me',
      [],
      [{ fromUserId: 'friend', toUserId: 'me', amountMinor: 200, voided: true }],
    )
    expect(net.friend ?? 0).toBe(0)
  })
})
