export type PaymentMethod = 'cash' | 'card' | 'debt'
export type SaleStatus = 'completed' | 'cancelled'
export type MovementType = 'in' | 'out' | 'sale' | 'return' | 'adjustment'
export type MemberRole = 'owner' | 'manager' | 'cashier'

export interface AuthUser {
  id: string
  email: string
  fullName?: string | null
}

export interface Store {
  id: string
  name: string
  currency: string
  address: string | null
  role: MemberRole
}

export interface Category {
  id: string
  store_id: string
  name: string
}

export interface Product {
  id: string
  store_id: string
  category_id: string | null
  name: string
  barcode: string | null
  unit: string
  purchase_price: number
  selling_price: number
  stock_quantity: number
  min_stock: number
  is_active: boolean
  created_at: string
}

export interface ProductInput {
  name: string
  category_id: string | null
  barcode: string | null
  unit: string
  purchase_price: number
  selling_price: number
  min_stock: number
  /** Only used when creating a product (initial stock). Later changes go through stock movements. */
  stock_quantity?: number
}

export interface SaleItem {
  id: string
  sale_id: string
  product_id: string | null
  product_name: string
  quantity: number
  unit_price: number
  unit_cost: number
  line_total: number
}

export interface Sale {
  id: string
  store_id: string
  customer_id: string | null
  customer_name?: string | null
  status: SaleStatus
  payment_method: PaymentMethod
  subtotal: number
  discount: number
  total: number
  cost_total: number
  paid_amount: number | null
  note: string | null
  created_at: string
  items: SaleItem[]
}

export interface CartLine {
  product_id: string
  name: string
  unit: string
  unit_price: number
  quantity: number
  available: number
}

export interface CompleteSaleInput {
  storeId: string
  requestId: string
  items: { product_id: string; quantity: number }[]
  paymentMethod: PaymentMethod
  discount: number
  customerId?: string | null
  paidAmount?: number | null
  note?: string | null
}

export interface Expense {
  id: string
  store_id: string
  category: string
  amount: number
  description: string | null
  expense_date: string // YYYY-MM-DD
  created_at: string
}

export interface ExpenseInput {
  category: string
  amount: number
  description: string | null
  expense_date: string
}

export interface Customer {
  id: string
  store_id: string
  name: string
  phone: string | null
  note: string | null
  created_at: string
}

export interface CustomerWithBalance extends Customer {
  total_debt: number
  total_paid: number
  balance: number
}

export interface CustomerInput {
  name: string
  phone: string | null
  note: string | null
}

export interface Debt {
  id: string
  customer_id: string
  sale_id: string | null
  amount: number
  paid_amount: number
  due_date: string | null
  note: string | null
  created_at: string
}

export interface DebtPayment {
  id: string
  customer_id: string
  amount: number
  method: 'cash' | 'card'
  note: string | null
  created_at: string
}

export interface InventoryMovement {
  id: string
  product_id: string | null
  product_name: string
  type: MovementType
  quantity: number
  stock_after: number
  unit_cost: number | null
  note: string | null
  created_at: string
}

export interface DateRange {
  from?: string // ISO timestamp, inclusive
  to?: string // ISO timestamp, exclusive
}
