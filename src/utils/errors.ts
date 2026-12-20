/** Turn Supabase/PostgREST/JS errors into a readable Uzbek message. */
export function errorMessage(err: unknown): string {
  if (!err) return "Noma'lum xatolik"
  if (typeof err === 'string') return err
  const e = err as { message?: string; code?: string; details?: string }
  const msg = e.message ?? ''
  if (e.code === '23505') return 'Bunday yozuv allaqachon mavjud (masalan, shtrix-kod takrorlangan)'
  if (e.code === '23514') return "Qiymat noto'g'ri (manfiy yoki ruxsat etilmagan)"
  if (e.code === '42501') return "Bu amal uchun ruxsatingiz yo'q"
  if (/Invalid login credentials/i.test(msg)) return "Email yoki parol noto'g'ri"
  if (/Email not confirmed/i.test(msg)) return 'Email tasdiqlanmagan. Pochtangizni tekshiring'
  if (/User already registered/i.test(msg)) return "Bu email bilan allaqachon ro'yxatdan o'tilgan"
  if (/Password should be at least/i.test(msg)) return "Parol kamida 6 belgidan iborat bo'lishi kerak"
  if (/Failed to fetch|NetworkError/i.test(msg)) return "Server bilan aloqa yo'q. Internetni tekshiring"
  return msg || "Noma'lum xatolik"
}
