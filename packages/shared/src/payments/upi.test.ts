import { describe, expect, it } from 'vitest'
import { amountMinorToUpi, buildUpiUri, UpiValidationError } from './upi'

describe('UPI intent', () => {
  it('formats paise as a two-decimal amount', () => {
    expect(amountMinorToUpi(120000)).toBe('1200.00')
    expect(amountMinorToUpi(1)).toBe('0.01')
  })

  it('builds an encoded UPI URI', () => {
    const uri = buildUpiUri({
      vpa: 'ravi.kumar@okhdfcbank',
      payeeName: 'Ravi Kumar',
      amountMinor: 120000,
      note: 'Dinner & cab',
      reference: 'SPLITIT-123',
    })

    expect(uri.startsWith('upi://pay?')).toBe(true)
    expect(uri).toContain('pa=ravi.kumar%40okhdfcbank')
    expect(uri).toContain('pn=Ravi%20Kumar')
    expect(uri).toContain('am=1200.00')
    expect(uri).toContain('cu=INR')
    expect(uri).toContain('tn=Dinner%20%26%20cab')
    expect(uri).toContain('tr=SPLITIT123')
  })

  it('rejects invalid VPAs and amounts', () => {
    expect(() =>
      buildUpiUri({ vpa: 'not-a-vpa', payeeName: 'X', amountMinor: 100 }),
    ).toThrow(UpiValidationError)
    expect(() =>
      buildUpiUri({ vpa: 'x@bank', payeeName: 'X', amountMinor: 0 }),
    ).toThrow(UpiValidationError)
  })
})
