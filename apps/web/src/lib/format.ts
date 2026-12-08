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
