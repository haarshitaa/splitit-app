export type UpiIntentInput = {
  vpa: string
  payeeName: string
  amountMinor: number
  note?: string
  reference?: string
}

export class UpiValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UpiValidationError'
  }
}

const VPA_PATTERN = /^[A-Za-z0-9._-]{2,64}@[A-Za-z]{2,64}$/

export function amountMinorToUpi(amountMinor: number): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new UpiValidationError('Amount must be a positive integer in paise.')
  }
  const rupees = Math.floor(amountMinor / 100)
  const paise = String(amountMinor % 100).padStart(2, '0')
  return `${rupees}.${paise}`
}

export function buildUpiUri(input: UpiIntentInput): string {
  const vpa = input.vpa.trim()
  if (!VPA_PATTERN.test(vpa)) {
    throw new UpiValidationError('Enter a valid UPI ID such as name@bank.')
  }

  const payeeName = input.payeeName.trim()
  if (!payeeName) {
    throw new UpiValidationError('A payee name is required.')
  }

  const parts = [
    `pa=${encodeURIComponent(vpa)}`,
    `pn=${encodeURIComponent(payeeName.slice(0, 100))}`,
    `am=${amountMinorToUpi(input.amountMinor)}`,
    'cu=INR',
  ]

  const note = input.note?.trim().slice(0, 50)
  if (note) parts.push(`tn=${encodeURIComponent(note)}`)

  const reference = input.reference?.replace(/[^A-Za-z0-9]/g, '').slice(0, 35)
  if (reference) parts.push(`tr=${reference}`)

  return `upi://pay?${parts.join('&')}`
}
