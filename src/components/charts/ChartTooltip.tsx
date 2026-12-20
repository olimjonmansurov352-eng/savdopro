import { formatUZS } from '../../utils/money'

interface Item {
  name?: string | number
  value?: number | string | readonly (number | string)[]
  color?: string
}

export function MoneyTooltip({ active, payload, label }: { active?: boolean; payload?: readonly Item[]; label?: string | number }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl bg-navy-950 px-3.5 py-2.5 text-xs text-white shadow-xl">
      <p className="mb-1.5 font-semibold text-navy-100">{label}</p>
      {payload.map((p) => (
        <p key={String(p.name)} className="flex items-center gap-2 py-0.5">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-navy-200">{p.name}:</span>
          <span className="num ml-auto pl-3 font-semibold">{formatUZS(Number(p.value))}</span>
        </p>
      ))}
    </div>
  )
}
