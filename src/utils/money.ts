/**
 * Money helpers. Amounts are stored as numeric(14,2) in so'm.
 * All arithmetic is done in integer tiyin (1/100 so'm) to avoid float errors.
 */
export const toTiyin = (value: number | string | null | undefined): number => {
  const n = typeof value === 'string' ? Number(value) : (value ?? 0)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 100)
}

export const fromTiyin = (tiyin: number): number => Math.round(tiyin) / 100

/** price × quantity, rounded to the nearest tiyin (quantity may be fractional, e.g. 0.5 kg). */
export const lineTotal = (price: number, quantity: number): number =>
  fromTiyin(Math.round(toTiyin(price) * roundQty(quantity)))

export const sumMoney = (values: Array<number | string | null | undefined>): number =>
  fromTiyin(values.reduce<number>((acc, v) => acc + toTiyin(v), 0))

export const subMoney = (a: number, b: number): number => fromTiyin(toTiyin(a) - toTiyin(b))

export const roundQty = (q: number): number => Math.round((Number(q) || 0) * 1000) / 1000

/** Parse user input like "1 250 000", "1250000,5" or "12.000" (thousands dot). */
export function parseMoney(input: string | number | null | undefined): number {
  if (typeof input === 'number') return Number.isFinite(input) ? fromTiyin(toTiyin(input)) : 0
  if (!input) return 0
  let s = String(input).replace(/[\s\u00a0']/g, '').replace(/so['’]?m/i, '')
  // "12.000.000" → thousands separators
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  s = s.replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? fromTiyin(toTiyin(n)) : 0
}

export function parseQty(input: string | number | null | undefined): number {
  if (typeof input === 'number') return roundQty(input)
  const n = Number(String(input ?? '').replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? roundQty(n) : 0
}

const group = (intPart: string) => intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

/** 1250000 → "1 250 000 so'm" */
export function formatUZS(value: number | string | null | undefined, opts: { currency?: boolean } = {}): string {
  const t = toTiyin(value)
  const neg = t < 0
  const abs = Math.abs(t)
  const whole = Math.floor(abs / 100)
  const frac = abs % 100
  const text = group(String(whole)) + (frac ? ',' + String(frac).padStart(2, '0') : '')
  return (neg ? '−' : '') + text + (opts.currency === false ? '' : " so'm")
}

/** Short form for charts: 1 250 000 → "1,3 mln" */
export function formatCompact(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1e9) return (value / 1e9).toFixed(1).replace('.', ',') + ' mlrd'
  if (abs >= 1e6) return (value / 1e6).toFixed(1).replace('.', ',') + ' mln'
  if (abs >= 1e3) return Math.round(value / 1e3) + ' ming'
  return String(Math.round(value))
}

export function formatQty(q: number): string {
  const r = roundQty(q)
  return Number.isInteger(r) ? group(String(r)) : String(r).replace('.', ',')
}
