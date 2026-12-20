import {
  BarChart3, Bell, Boxes, ChevronDown, HandCoins, LayoutDashboard, LogOut, Menu, Package, Receipt, Settings, ShoppingCart, X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { DemoBanner } from '../components/DemoBanner'
import { InstallAppButton } from '../components/InstallApp'
import { Logo } from '../components/Logo'
import { useAuth, useStore } from '../hooks/useAuth'
import { api } from '../services'
import type { Product } from '../types'
import { isLowStock } from '../utils/analytics'
import { cn } from '../utils/cn'
import { formatQty } from '../utils/money'

const NAV = [
  { to: '/', label: 'Bosh sahifa', icon: LayoutDashboard, end: true },
  { to: '/pos', label: 'Kassa', icon: ShoppingCart },
  { to: '/products', label: 'Mahsulotlar', icon: Package },
  { to: '/inventory', label: 'Ombor', icon: Boxes },
  { to: '/expenses', label: 'Xarajatlar', icon: Receipt },
  { to: '/customers', label: 'Mijozlar va nasiya', icon: HandCoins },
  { to: '/reports', label: 'Hisobotlar', icon: BarChart3 },
  { to: '/settings', label: 'Sozlamalar', icon: Settings },
]

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const store = useStore()
  return (
    <div className="flex h-full flex-col bg-navy-950 text-navy-100">
      <div className="px-5 pt-6 pb-5">
        <Logo />
      </div>
      <div className="mx-4 mb-4 rounded-xl bg-white/5 px-3.5 py-3 ring-1 ring-white/10">
        <p className="text-[11px] font-medium text-navy-300">Do'kon</p>
        <p className="truncate text-sm font-semibold text-white">{store.name}</p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition',
                isActive ? 'bg-brand-500 text-white shadow-lg shadow-brand-900/30' : 'text-navy-200 hover:bg-white/5 hover:text-white',
              )
            }
          >
            <Icon className="size-[18px] shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>
      <InstallAppButton className="mx-4 mt-4" />
      <div className="m-4 rounded-xl bg-gradient-to-br from-brand-500/20 to-brand-500/5 p-4 ring-1 ring-brand-400/20">
        <p className="text-sm font-semibold text-white">Tezkor savdo</p>
        <p className="mt-1 text-xs text-navy-200">Kassada shtrix-kodni skanerlang — tovar avtomatik qo'shiladi.</p>
        <Link to="/pos" onClick={onNavigate} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-sm font-semibold text-white transition hover:bg-brand-400">
          <ShoppingCart className="size-4" /> Kassani ochish
        </Link>
      </div>
    </div>
  )
}

function LowStockBell() {
  const store = useStore()
  const location = useLocation()
  const [items, setItems] = useState<Product[]>([])
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    api.products.list(store.id).then((p) => alive && setItems(p.filter(isLowStock))).catch(() => {})
    return () => {
      alive = false
    }
  }, [store.id, location.pathname])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative grid size-10 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800" aria-label="Bildirishnomalar">
        <Bell className="size-5" />
        {items.length > 0 && (
          <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{items.length}</span>
        )}
      </button>
      {open && (
        <div className="pop-in absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-slate-200">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold">Kam qolgan mahsulotlar</p>
            <p className="text-xs text-slate-500">Qoldiq minimal darajaga yetgan yoki tugagan</p>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">Hammasi joyida, kam qolgan tovar yo'q</li>}
            {items.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 border-b border-slate-50 px-4 py-2.5 text-sm last:border-0">
                <span className="truncate">{p.name}</span>
                <span className={cn('num shrink-0 font-semibold', p.stock_quantity <= 0 ? 'text-rose-600' : 'text-amber-600')}>
                  {p.stock_quantity <= 0 ? 'Tugagan' : `${formatQty(p.stock_quantity)} ${p.unit}`}
                </span>
              </li>
            ))}
          </ul>
          <Link to="/inventory" onClick={() => setOpen(false)} className="block bg-slate-50 px-4 py-2.5 text-center text-sm font-semibold text-brand-700 hover:bg-slate-100">
            Omborga o'tish
          </Link>
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const name = user?.fullName || user?.email || ''
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('')
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-xl py-1 pr-2 pl-1 transition hover:bg-slate-100">
        <span className="grid size-8 place-items-center rounded-lg bg-navy-900 text-xs font-bold text-white">{initials || 'U'}</span>
        <span className="hidden max-w-40 truncate text-sm font-medium text-slate-700 sm:block">{name}</span>
        <ChevronDown className="size-4 text-slate-400" />
      </button>
      {open && (
        <div className="pop-in absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-slate-200">
          <p className="truncate px-3 py-2 text-xs text-slate-500">{user?.email}</p>
          <Link to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-100">
            <Settings className="size-4" /> Sozlamalar
          </Link>
          <button
            onClick={async () => {
              await signOut()
              navigate('/login', { replace: true })
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="size-4" /> Chiqish
          </button>
        </div>
      )}
    </div>
  )
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const current = NAV.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)))

  useEffect(() => setMobileOpen(false), [location.pathname])

  return (
    <div className="flex min-h-screen flex-col" style={{ '--banner-h': api.mode === 'demo' ? '32px' : '0px' } as React.CSSProperties}>
      <div className="flex flex-1">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block">
          <Sidebar />
        </aside>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="fade-in absolute inset-0 bg-navy-950/60" onClick={() => setMobileOpen(false)} />
            <div className="pop-in absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">
              <Sidebar onNavigate={() => setMobileOpen(false)} />
              <button onClick={() => setMobileOpen(false)} className="absolute top-5 right-3 rounded-lg p-2 text-navy-200 hover:bg-white/10" aria-label="Menyuni yopish">
                <X className="size-5" />
              </button>
            </div>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <DemoBanner />
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/85 px-4 backdrop-blur sm:px-6">
            <button onClick={() => setMobileOpen(true)} className="-ml-1 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Menyu">
              <Menu className="size-5" />
            </button>
            <p className="truncate text-sm font-semibold text-slate-700 lg:hidden">{current?.label}</p>
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <Link to="/pos" className="hidden h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 sm:inline-flex">
                <ShoppingCart className="size-4" /> Yangi sotuv
              </Link>
              <LowStockBell />
              <UserMenu />
            </div>
          </header>
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <div className="mx-auto w-full max-w-7xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}
