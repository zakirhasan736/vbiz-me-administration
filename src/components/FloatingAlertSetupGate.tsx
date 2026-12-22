'use client'

import { PopOnScreenTip } from '@/components/PopOnScreenTip'
import { isAndroidDevice, isIosDevice, isPwaStandalone, readNotificationPermission } from '@/lib/push/iosPushGuidance'
import { BellRing } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

/** Per app (Backoffice / one public card): once confirmed, the setup never shows again there. */
export function floatingSetupStorageKey(app: string): string {
  return `vbiz_floating_alerts_confirmed_v1:${app}`
}

function confirmed(app: string): boolean {
  try {
    return window.localStorage.getItem(floatingSetupStorageKey(app)) === '1'
  } catch {
    return false
  }
}

/**
 * Shown when the installed Home Screen app (Backoffice or a public card) opens on a phone that
 * allowed notifications: the one-time phone setting that makes alerts slide over the screen
 * (Xiaomi: Floating notifications). A website cannot check or switch that setting, so the screen
 * comes back every time the app opens until the person confirms they turned it on.
 */
export function shouldShowFloatingSetup(app: string): boolean {
  if (typeof window === 'undefined') return false
  if (!isPwaStandalone()) return false
  if (!isAndroidDevice() && !isIosDevice()) return false
  if (readNotificationPermission() !== 'granted') return false
  return !confirmed(app)
}

type Props = {
  /** Storage key part: "backoffice" or the public card slug. */
  app: string
  /** Name of the app on the phone's app list, e.g. "Backoffice" or the card's name. */
  appName: string
}

export function FloatingAlertSetupGate({ app, appName }: Props) {
  const [open, setOpen] = useState(false)
  const [ios, setIos] = useState(false)

  useEffect(() => {
    const check = () => {
      if (shouldShowFloatingSetup(app)) {
        setIos(isIosDevice())
        setOpen(true)
      }
    }
    check()
    // Also right after the person allows notifications in this session.
    let status: PermissionStatus | null = null
    void navigator.permissions
      ?.query({ name: 'notifications' as PermissionName })
      .then((result) => {
        status = result
        result.onchange = check
      })
      .catch(() => undefined)
    return () => {
      if (status) status.onchange = null
    }
  }, [app])

  if (!open || typeof document === 'undefined') return null

  const done = () => {
    try {
      window.localStorage.setItem(floatingSetupStorageKey(app), '1')
    } catch {
      /* private mode: just close */
    }
    setOpen(false)
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[10060] flex items-end justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:items-center"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="floating-setup-title"
        data-testid="floating-alert-setup"
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl dark:bg-slate-950"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
            <BellRing className="h-5 w-5" />
          </span>
          <div>
            <h2 id="floating-setup-title" className="text-base font-black text-slate-900 dark:text-white">
              One last step: pop-up alerts
            </h2>
            <p className="text-xs font-medium text-slate-500">
              Required so alerts slide over the screen while you use your phone.
            </p>
          </div>
        </div>
        <PopOnScreenTip platform={ios ? 'ios' : 'android'} appName={appName} className="mt-4" />
        <p className="mt-3 text-[11px] font-medium text-slate-500">
          This screen shows each time you open the app until you confirm. Lock screen and notification bar alerts
          already work.
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={done}
            className="w-full rounded-full bg-slate-900 py-3 text-sm font-black text-white dark:bg-white dark:text-slate-900"
          >
            I turned it on
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-full rounded-full py-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            Remind me next time
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
