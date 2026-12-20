import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <p className="text-6xl font-bold text-brand-600">404</p>
        <h1 className="mt-3 text-xl font-semibold">Sahifa topilmadi</h1>
        <Link to="/" className="mt-4 inline-block font-semibold text-brand-700 hover:underline">Bosh sahifaga qaytish</Link>
      </div>
    </div>
  )
}
