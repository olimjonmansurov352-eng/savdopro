import { cn } from '../utils/cn'

export function Logo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 64 64" className="size-9 shrink-0" aria-hidden>
        <rect width="64" height="64" rx="16" fill={dark ? '#0b1730' : '#10b981'} />
        <path d="M18 24h28l-3 21H21z" fill={dark ? '#10b981' : '#fff'} />
        <path d="M25 24v-3a7 7 0 0 1 14 0v3" fill="none" stroke={dark ? '#fff' : '#0b1730'} strokeWidth="4" strokeLinecap="round" />
      </svg>
      <span className={cn('text-xl font-bold tracking-tight', dark ? 'text-slate-900' : 'text-white')}>
        Savdo<span className="text-brand-400">Pro</span>
      </span>
    </div>
  )
}
