// Date helpers. All dates are ISO yyyy-mm-dd strings interpreted in the
// Asia/Kolkata calendar. We never use Date objects for day arithmetic to
// avoid timezone drift; everything is computed on plain calendar dates.

export function toISODate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISO(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number)
  return { y, m, d }
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function addDays(iso: string, days: number): string {
  const { y, m, d } = parseISO(iso)
  const dt = new Date(y, m - 1, d + days)
  return toISODate(dt)
}

export function compareISO(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function todayKolkata(): string {
  // Asia/Kolkata is UTC+5:30 with no DST.
  const now = new Date()
  const kolkata = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000)
  return toISODate(kolkata)
}

export function monthOf(iso: string): string {
  return iso.slice(0, 7)
}

export function monthRange(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number)
  return { start: `${month}-01`, end: `${month}-${String(daysInMonth(y, m)).padStart(2, '0')}` }
}

export function formatINR(amount: number): string {
  // Indian numbering: 1,23,456.78
  const [intPart, decPart] = Math.abs(amount).toFixed(2).split('.')
  const lastThree = intPart.slice(-3)
  const rest = intPart.slice(0, -3)
  const grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  const formatted = rest ? `${grouped},${lastThree}` : lastThree
  return `${amount < 0 ? '-' : ''}₹${formatted}.${decPart}`
}

export function formatDateLong(iso: string): string {
  const { y, m, d } = parseISO(iso)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}
