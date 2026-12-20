import type {
  AuthUser, Category, CompleteSaleInput, Customer, CustomerInput, CustomerWithBalance, DateRange, Debt, DebtPayment,
  Expense, ExpenseInput, InventoryMovement, Product, ProductInput, Sale, Store,
} from '../types'

export interface SignUpInput {
  email: string
  password: string
  fullName: string
  storeName: string
}

/**
 * The single data-access contract. Implemented by the Supabase backend and by
 * the in-memory demo backend, so pages never know which one is running.
 */
export interface Api {
  mode: 'supabase' | 'demo'

  auth: {
    getUser(): Promise<AuthUser | null>
    signIn(email: string, password: string): Promise<AuthUser>
    signUp(input: SignUpInput): Promise<{ user: AuthUser | null; needsConfirmation: boolean }>
    signOut(): Promise<void>
    onChange(cb: (user: AuthUser | null) => void): () => void
  }

  stores: {
    current(): Promise<Store | null>
    update(id: string, patch: { name: string; address: string | null }): Promise<void>
  }

  categories: {
    list(storeId: string): Promise<Category[]>
    create(storeId: string, name: string): Promise<Category>
    remove(id: string): Promise<void>
  }

  products: {
    list(storeId: string): Promise<Product[]>
    create(storeId: string, input: ProductInput): Promise<Product>
    update(id: string, input: ProductInput): Promise<Product>
    remove(id: string): Promise<void>
  }

  sales: {
    /** Atomic and idempotent on input.requestId. Returns the sale id. */
    complete(input: CompleteSaleInput): Promise<string>
    list(storeId: string, range?: DateRange & { limit?: number }): Promise<Sale[]>
    get(id: string): Promise<Sale | null>
    cancel(id: string): Promise<void>
  }

  inventory: {
    adjust(input: { productId: string; type: 'in' | 'out'; quantity: number; unitCost?: number | null; note?: string | null }): Promise<number>
    movements(storeId: string, opts?: { productId?: string; limit?: number } & DateRange): Promise<InventoryMovement[]>
  }

  expenses: {
    list(storeId: string, range?: { from?: string; to?: string }): Promise<Expense[]> // YYYY-MM-DD, inclusive
    create(storeId: string, input: ExpenseInput): Promise<Expense>
    update(id: string, input: ExpenseInput): Promise<Expense>
    remove(id: string): Promise<void>
  }

  customers: {
    list(storeId: string): Promise<CustomerWithBalance[]>
    get(id: string): Promise<CustomerWithBalance | null>
    create(storeId: string, input: CustomerInput): Promise<Customer>
    update(id: string, input: CustomerInput): Promise<Customer>
    remove(id: string): Promise<void>
    debts(customerId: string): Promise<Debt[]>
    payments(customerId: string): Promise<DebtPayment[]>
    addDebt(storeId: string, input: { customerId: string; amount: number; note: string | null; dueDate: string | null }): Promise<Debt>
    /** Idempotent on requestId. */
    pay(input: { customerId: string; requestId: string; amount: number; method: 'cash' | 'card'; note: string | null }): Promise<string>
  }
}
