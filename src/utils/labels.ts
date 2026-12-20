import type { MovementType, PaymentMethod } from '../types'

export const PAYMENT_LABELS: Record<PaymentMethod, string> = { cash: 'Naqd', card: 'Karta', debt: 'Nasiya' }
export const MOVEMENT_LABELS: Record<MovementType, string> = {
  in: 'Kirim',
  out: 'Chiqim',
  sale: 'Sotuv',
  return: 'Qaytarish',
  adjustment: "To'g'rilash",
}
export const UNITS = ['dona', 'kg', 'litr', 'metr', 'paket', 'quti']
export const EXPENSE_CATEGORIES = ['Ijara', 'Kommunal', 'Ish haqi', 'Transport', 'Soliq', 'Reklama', 'Boshqa']
