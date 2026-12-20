import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../utils/cn'

type Tone = 'green' | 'navy' | 'amber' | 'red' | 'blue' | 'violet'
const tones: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-600',
  navy: 'bg-navy-50 text-navy-700',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-rose-50 text-rose-600',
  blue: 'bg-sky-50 text-sky-600',
  violet: 'bg-indigo-50 text-indigo-600',
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'green', loading }: { label: string; value: ReactNode; hint?: ReactNode; icon: LucideIcon; tone?: Tone; loading?: boolean }) {
  return (
    <div className="card group p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl transition group-hover:scale-105', tones[tone])}>
          <Icon className="size-[18px]" />
        </span>
      </div>
      {loading ? (
        <div className="mt-3 h-8 w-32 animate-pulse rounded-lg bg-slate-200/70" />
      ) : (
        <p className="num mt-2 text-[22px] font-bold tracking-tight text-slate-900 sm:text-2xl">{value}</p>
      )}
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  )
}
