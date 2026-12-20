import type { ReactNode } from 'react'
import { cn } from '../../utils/cn'

type Tone = 'green' | 'red' | 'amber' | 'slate' | 'blue' | 'navy'
const tones: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  red: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/10',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/15',
  navy: 'bg-navy-50 text-navy-700 ring-navy-600/15',
}

export function Badge({ tone = 'slate', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset', tones[tone], className)}>{children}</span>
}
