import { FlaskConical } from 'lucide-react'
import { api } from '../services'

export function DemoBanner() {
  if (api.mode !== 'demo') return null
  return (
    <div className="flex min-h-8 items-center justify-center gap-2 bg-amber-400 px-4 py-1.5 text-center text-xs font-semibold text-amber-950 sm:text-sm" title="Doimiy saqlash uchun Supabase'ni ulang (README)">
      <FlaskConical className="size-4 shrink-0" />
      Demo rejim: ma'lumotlar saqlanmaydi, sahifa yangilanganda tiklanadi
    </div>
  )
}
