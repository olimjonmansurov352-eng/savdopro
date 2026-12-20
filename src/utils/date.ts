const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
const MONTHS_SHORT = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek']

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as YYYY-MM-DD (never via toISOString, which is UTC). */
export const toDateKey = (d: Date | string | number): string => {
  const x = new Date(d)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}

export const todayKey = () => toDateKey(new Date())

/** Parse YYYY-MM-DD as a LOCAL date (Date('2026-01-02') would be UTC midnight). */
export const parseDateKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export const startOfDay = (d: Date = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const startOfMonth = (d: Date = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1)
export const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1)
/** Monday-based week start. */
export const startOfWeek = (d: Date = new Date()) => {
  const s = startOfDay(d)
  const dow = (s.getDay() + 6) % 7
  return addDays(s, -dow)
}

export const monthKey = (d: Date | string) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}`
}

export const formatDate = (d: Date | string) => {
  const x = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? parseDateKey(d) : new Date(d)
  return `${x.getDate()}-${MONTHS[x.getMonth()]} ${x.getFullYear()}`
}
export const formatDateShort = (d: Date | string) => {
  const x = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? parseDateKey(d) : new Date(d)
  return `${x.getDate()} ${MONTHS_SHORT[x.getMonth()]}`
}
export const formatTime = (d: Date | string) => {
  const x = new Date(d)
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`
}
export const formatDateTime = (d: Date | string) => `${formatDateShort(d)}, ${formatTime(d)}`
export const formatMonth = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}
export const monthName = (m: number) => MONTHS[m]
