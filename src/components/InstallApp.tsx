import { Download, Share, SquarePlus } from 'lucide-react'
import { useState } from 'react'
import { promptInstall, useInstallState } from '../lib/pwa'
import { cn } from '../utils/cn'
import { Modal } from './ui/Modal'

/**
 * "Install the app" button. On Chrome/Edge/Android it opens the browser's own
 * install dialog; on iPhone/iPad it explains the Share → Add to Home Screen steps.
 * Hidden when already running as an installed app or when installing isn't possible.
 */
export function InstallAppButton({ className, variant = 'dark' }: { className?: string; variant?: 'dark' | 'light' }) {
  const { canPrompt, installed, platform } = useInstallState()
  const [iosHelp, setIosHelp] = useState(false)
  if (installed || (!canPrompt && platform !== 'ios')) return null

  return (
    <div className={className}>
      <button
        onClick={() => (canPrompt ? void promptInstall() : setIosHelp(true))}
        className={cn(
          'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition',
          variant === 'dark'
            ? 'bg-white/5 text-white ring-1 ring-white/10 hover:bg-white/10'
            : 'bg-brand-50 text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100',
        )}
      >
        <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', variant === 'dark' ? 'bg-brand-500 text-white' : 'bg-brand-600 text-white')}>
          <Download className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block">Ilovani o'rnatish</span>
          <span className={cn('block text-xs font-normal', variant === 'dark' ? 'text-navy-300' : 'text-brand-700/80')}>
            Telefon yoki kompyuterga
          </span>
        </span>
      </button>
      <Modal open={iosHelp} onClose={() => setIosHelp(false)} title="iPhone'ga o'rnatish" description="Safari brauzerida 2 qadam" size="sm">
        <ol className="space-y-4 text-sm text-slate-700">
          <li className="flex gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100"><Share className="size-4" /></span>
            <span>Pastdagi <b>Ulashish</b> (Share) tugmasini bosing.</span>
          </li>
          <li className="flex gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100"><SquarePlus className="size-4" /></span>
            <span><b>"Bosh ekranga qo'shish"</b> (Add to Home Screen) ni tanlang va <b>Qo'shish</b> ni bosing.</span>
          </li>
        </ol>
        <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">SavdoPro belgisi bosh ekranda paydo bo'ladi va alohida ilova kabi ochiladi.</p>
      </Modal>
    </div>
  )
}
