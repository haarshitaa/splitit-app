export function formatInr(minor: number): string {
  const value = Math.trunc(minor)
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)
  const rupees = Math.floor(abs / 100)
  const paise = String(abs % 100).padStart(2, '0')
  return `${sign}₹${new Intl.NumberFormat('en-IN').format(rupees)}.${paise}`
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

export const GROUP_CATEGORIES = [
  { value: 'home', label: 'Home & roommates' },
  { value: 'trip', label: 'Trip' },
  { value: 'couple', label: 'Couple' },
  { value: 'event', label: 'Event' },
  { value: 'general', label: 'General' },
  { value: 'other', label: 'Other' },
] as const

export function categoryLabel(value: string): string {
  return GROUP_CATEGORIES.find((category) => category.value === value)?.label ?? value
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || '?'
}

export function parseRupeesToPaise(value: string): number | null {
  const cleaned = value.replace(/,/g, '').trim()
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null
  const [rupees, paise = ''] = cleaned.split('.')
  const result = Number(rupees) * 100 + Number(paise.padEnd(2, '0'))
  return Number.isSafeInteger(result) ? result : null
}

export function paiseToInput(minor: number): string {
  const safe = Math.max(0, Math.trunc(minor))
  return `${Math.floor(safe / 100)}.${String(safe % 100).padStart(2, '0')}`
}

export function parsePercentToBp(value: string): number | null {
  const cleaned = value.replace('%', '').trim()
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null
  const bp = Math.round(Number(cleaned) * 100)
  return Number.isSafeInteger(bp) && bp >= 0 && bp <= 10_000 ? bp : null
}

export function percentBpToInput(bp: number): string {
  return (bp / 100).toFixed(2)
}
