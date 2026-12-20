import { describe, expect, it } from 'vitest'
import { formatUZS, lineTotal, parseMoney, parseQty, subMoney, sumMoney } from './money'

describe('money', () => {
  it('sums without floating point drift', () => {
    expect(0.1 + 0.2).not.toBe(0.3)
    expect(sumMoney([0.1, 0.2])).toBe(0.3)
    expect(sumMoney(['1250000.50', 99.5, null])).toBe(1250100)
    expect(subMoney(1000.1, 0.2)).toBe(999.9)
  })
  it('computes line totals for fractional quantities', () => {
    expect(lineTotal(22000, 0.5)).toBe(11000)
    expect(lineTotal(13333.33, 3)).toBe(39999.99)
    expect(lineTotal(1600, 12)).toBe(19200)
  })
  it('parses user input', () => {
    expect(parseMoney('1 250 000')).toBe(1250000)
    expect(parseMoney('12.000.000')).toBe(12000000)
    expect(parseMoney('1250,5')).toBe(1250.5)
    expect(parseMoney("14 000 so'm")).toBe(14000)
    expect(parseMoney('-5')).toBe(0)
    expect(parseMoney('abc')).toBe(0)
    expect(parseQty('0,5')).toBe(0.5)
  })
  it('formats so\'m', () => {
    expect(formatUZS(1250000)).toBe("1 250 000 so'm")
    expect(formatUZS(1250.5, { currency: false })).toBe('1 250,50')
    expect(formatUZS(-3000)).toBe("−3 000 so'm")
  })
})
