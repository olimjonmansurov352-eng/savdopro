import { BarChart3, Boxes, HandCoins, ShoppingCart } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { DemoBanner } from '../components/DemoBanner'
import { InstallAppButton } from '../components/InstallApp'
import { Logo } from '../components/Logo'

const FEATURES = [
  { icon: ShoppingCart, title: 'Tezkor kassa', text: 'Shtrix-kod, naqd, karta va nasiya savdo' },
  { icon: Boxes, title: 'Ombor nazorati', text: 'Kirim-chiqim tarixi, kam qolgan tovarlar' },
  { icon: HandCoins, title: 'Nasiya daftari', text: "Qarz va qisman to'lovlar bir joyda" },
  { icon: BarChart3, title: 'Aniq foyda', text: 'Tannarx va xarajatlarni hisobga olgan hisobot' },
]

export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <DemoBanner />
      <div className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
        <aside className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col">
          <div className="pointer-events-none absolute -top-32 -right-32 size-[28rem] rounded-full bg-brand-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-40 -left-24 size-[26rem] rounded-full bg-sky-500/10 blur-3xl" />
          <Logo />
          <div className="relative mt-auto max-w-lg">
            <h2 className="text-4xl leading-tight font-bold tracking-tight">Do'koningizni bitta ekrandan boshqaring</h2>
            <p className="mt-4 text-lg text-navy-200">Savdo, ombor, xarajatlar va nasiyalar — kichik do'konlar uchun yaratilgan zamonaviy tizim.</p>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <li key={title} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 backdrop-blur">
                  <Icon className="size-5 text-brand-400" />
                  <p className="mt-3 font-semibold">{title}</p>
                  <p className="mt-1 text-sm text-navy-200">{text}</p>
                </li>
              ))}
            </ul>
          </div>
          <p className="relative mt-12 text-sm text-navy-300">© {new Date().getFullYear()} SavdoPro</p>
        </aside>
        <main className="flex items-center justify-center bg-white px-5 py-10 sm:px-10">
          <div className="w-full max-w-sm">
            <Logo dark className="mb-10 lg:hidden" />
            <Outlet />
            <InstallAppButton variant="light" className="mt-8" />
          </div>
        </main>
      </div>
    </div>
  )
}
