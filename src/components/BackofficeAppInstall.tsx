'use client'

import { isAndroidDevice, isDesktopSafari, isIosChrome, isIosDevice } from '@/lib/push/iosPushGuidance'
import { canPromptInstall, promptInstall, subscribeInstallPrompt } from '@/lib/pwa/installPrompt'
import { isStandaloneDisplay } from '@/lib/pwa/pwaInstallEnv'
import { CheckCircle2, Home, Share } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'

type Platform = 'installed' | 'ios' | 'ios-chrome' | 'android' | 'mac-safari' | 'desktop'

function detectPlatform(): Platform {
  if (isStandaloneDisplay()) return 'installed'
  if (isIosDevice()) return isIosChrome() ? 'ios-chrome' : 'ios'
  if (isAndroidDevice()) return 'android'
  if (isDesktopSafari()) return 'mac-safari'
  return 'desktop'
}

/**
 * "Add the vBiz Me back office to your Home Screen" for card owners.
 *
 * Owner alerts are tied to the back-office app (manifest /backoffice.webmanifest, start "/"),
 * not to a public card's Home Screen icon (/vCard/{slug}/). On iPhone/iPad every Home Screen web
 * app has its own storage and its own push subscription, so an owner who installed their public
 * card got customer (follower) alerts there, never owner alerts. This makes the right install
 * obvious on every platform.
 */
export function BackofficeAppInstall({ compact = false }: { compact?: boolean }) {
  const [platform, setPlatform] = useState<Platform | null>(null)
  const canInstall = useSyncExternalStore(subscribeInstallPrompt, canPromptInstall, () => false)
  const [installing, setInstalling] = useState(false)

  useEffect(() => {
    let cancelled = false
    // Browser-only checks, read after mount.
    void Promise.resolve().then(() => {
      if (!cancelled) setPlatform(detectPlatform())
    })
    const onInstalled = () => setPlatform('installed')
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      cancelled = true
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (!platform) return null

  const card = compact
    ? 'mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5'
    : 'rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/5'

  if (platform === 'installed') {
    if (compact) return null
    return (
      <div className={card}>
        <p className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" /> You&apos;re using the vBiz Me back-office app on this device.
        </p>
      </div>
    )
  }

  const iphone = platform === 'ios' || platform === 'ios-chrome'
  const cardIconNote = (
    <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
      A Home Screen icon of your <strong>public card</strong> is for your customers. It does not get your owner alerts.
      Add <strong>this back office</strong> instead.
    </p>
  )

  return (
    <div className={card} data-testid="backoffice-app-install">
      <div className="mb-2 flex items-center gap-2">
        <Home className="h-5 w-5 text-slate-500" />
        <h2 className="font-black text-slate-900 dark:text-white">
          {iphone ? 'Add the back office to your Home Screen' : 'Install the vBiz Me back-office app'}
        </h2>
      </div>

      {iphone ? (
        <>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Required on iPhone and iPad: alerts only work from the Home Screen app.
          </p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm font-medium text-slate-600 dark:text-slate-300">
            <li>Stay on this back-office page (not your public card).</li>
            <li className="flex flex-wrap items-center gap-1">
              Tap <Share className="inline h-3.5 w-3.5" aria-hidden /> <strong>Share</strong>
              {platform === 'ios-chrome' ? ' (in the address bar)' : ''}, then <strong>Add to Home Screen</strong> →{' '}
              <strong>Add</strong>.
            </li>
            <li>
              Open the new <strong>Backoffice - your card name</strong> icon (your photo) and sign in.
            </li>
            <li>
              Go to <strong>Settings → Notifications</strong> and tap <strong>Allow</strong>.
            </li>
          </ol>
          {cardIconNote}
        </>
      ) : (
        <>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {platform === 'android'
              ? 'Recommended: the app opens straight to your back office and keeps alerts reliable.'
              : 'Optional: alerts already work in this browser. The app gives you a Dock / taskbar icon.'}
          </p>
          {canInstall ? (
            <button
              type="button"
              disabled={installing}
              onClick={() => {
                setInstalling(true)
                void promptInstall().finally(() => setInstalling(false))
              }}
              className="mt-3 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-black text-white disabled:opacity-60 dark:bg-white dark:text-slate-900"
            >
              {installing ? 'Installing…' : 'Install back-office app'}
            </button>
          ) : (
            <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
              {platform === 'android'
                ? 'Open the browser menu (⋮) on this page and tap Install app or Add to Home screen.'
                : platform === 'mac-safari'
                  ? 'In Safari, choose File → Add to Dock while on this page.'
                  : 'Use the install icon in the address bar, or the browser menu → Install vBiz Me.'}
            </p>
          )}
          {platform === 'android' ? cardIconNote : null}
        </>
      )}
    </div>
  )
}
