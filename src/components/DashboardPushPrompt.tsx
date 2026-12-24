'use client'

import { BackofficeAppInstall } from '@/components/BackofficeAppInstall'
import {
  DASHBOARD_PUSH_PROMPT_EVENT,
  dashboardPushPromptSeenThisSession,
  ensureNotificationPermission,
  getNotificationPrefs,
  markDashboardPushPromptSeenThisSession,
  NOTIFICATIONS_EVENT,
} from '@/lib/notifications'
import { isIosDevice, readNotificationPermission, shouldShowIosHomeScreenPushGuide } from '@/lib/push/iosPushGuidance'
import { isMobileAppConnectedOnThisPhone } from '@/lib/push/mobileAppHandOff'
import { isOwnerPushPending, markOwnerPushPending, registerOwnerPushForCurrentUser } from '@/lib/push/registerOwnerPush'
import { canPromptInstall, promptInstall, subscribeInstallPrompt } from '@/lib/pwa/installPrompt'
import { Bell, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

/**
 * After login, ask admin / corporate / single-card owners to allow browser
 * notifications, then register this device as an **owner** Web Push target
 * for their cards (separate from public-card saver/follower push).
 *
 * Once Allow succeeds, the subscription is stored server-side and the service
 * worker delivers OS push even when this tab / browser window is closed.
 */
export function DashboardPushPrompt() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  // iPhone/iPad browser tab: Web Push needs the Home Screen app — show steps, not Allow.
  const [iosGuide, setIosGuide] = useState(false)
  // Android / desktop Chrome / Edge: offer "Install app" next to Allow (optional — push
  // works in the browser too). iPhone uses the Home Screen steps instead.
  const canInstall = useSyncExternalStore(subscribeInstallPrompt, canPromptInstall, () => false)
  const syncAttempts = useRef(0)

  const closeForSession = useCallback(() => {
    markDashboardPushPromptSeenThisSession()
    setOpen(false)
  }, [])

  const syncOwnerPush = useCallback(async () => {
    if (isMobileAppConnectedOnThisPhone()) return { registered: 0 }
    if (!getNotificationPrefs().browserPush) return { registered: 0 }
    if (readNotificationPermission() !== 'granted') return { registered: 0 }
    return registerOwnerPushForCurrentUser()
  }, [])

  const maybeOpen = useCallback(() => {
    if (isMobileAppConnectedOnThisPhone()) return
    if (shouldShowIosHomeScreenPushGuide()) {
      if (!getNotificationPrefs().browserPush) return
      setIosGuide(true)
      setOpen(true)
      return
    }
    const permission = readNotificationPermission()
    if (permission === 'unsupported' || permission === 'granted') return
    if (!getNotificationPrefs().browserPush) return
    setHint(
      permission === 'denied'
        ? 'Notifications are blocked for this site. Use Allow below, or tap the lock icon in the address bar and set Notifications to Allow.'
        : null
    )
    setOpen(true)
  }, [])

  // Keep owner Web Push registered after first Allow (retry until server has the endpoint).
  useEffect(() => {
    let cancelled = false
    let retryTimer: number | undefined

    const scheduleRetry = (delayMs: number) => {
      if (retryTimer) window.clearTimeout(retryTimer)
      retryTimer = window.setTimeout(() => void run(), delayMs)
    }

    const run = async () => {
      if (cancelled) return
      if (isMobileAppConnectedOnThisPhone()) return
      if (!getNotificationPrefs().browserPush) return
      // iPhone/iPad Safari or Chrome tab: no push until opened from the Home Screen icon.
      // Previously this silently returned, so iPhone owners never learned why alerts
      // only showed while the backoffice was open.
      if (shouldShowIosHomeScreenPushGuide()) {
        if (!dashboardPushPromptSeenThisSession()) maybeOpen()
        return
      }
      const permission = readNotificationPermission()
      if (permission === 'unsupported') return

      if (permission === 'granted') {
        const result = await syncOwnerPush()
        if (cancelled) return
        if (result.registered > 0) {
          syncAttempts.current = 0
          return
        }
        // Never give up while this session is open — closed-browser push depends on it.
        syncAttempts.current += 1
        const delay = Math.min(30000, 1000 * Math.min(syncAttempts.current, 12))
        scheduleRetry(delay)
        return
      }

      if (dashboardPushPromptSeenThisSession()) return
      maybeOpen()
      // iPhone/iPad only show the permission prompt from a tap. Asking on load shows nothing there
      // and can come back "denied", so on iOS the pop-up waits for the owner to tap Allow.
      if (readNotificationPermission() === 'default' && !isIosDevice()) {
        const next = await ensureNotificationPermission()
        if (cancelled) return
        window.dispatchEvent(new Event(NOTIFICATIONS_EVENT))
        if (next === 'granted') {
          markOwnerPushPending()
          await syncOwnerPush()
          markDashboardPushPromptSeenThisSession()
          setOpen(false)
          if (isOwnerPushPending()) scheduleRetry(1500)
        }
      }
    }

    const bootTimer = window.setTimeout(() => {
      void (async () => {
        try {
          const cache = await caches.open('vbiz-owner-push-meta')
          const flag = await cache.match('/__vbiz_owner_reregister')
          if (flag) {
            markOwnerPushPending()
            await cache.delete('/__vbiz_owner_reregister')
          }
        } catch {
          /* ignore */
        }
        void run()
      })()
    }, 400)

    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      if (readNotificationPermission() !== 'granted') return
      syncAttempts.current = 0
      void run()
    }
    const onOnline = () => {
      if (readNotificationPermission() !== 'granted') return
      syncAttempts.current = 0
      void run()
    }
    const onSwMessage = (event: MessageEvent) => {
      const type = (event.data as { type?: string } | null)?.type
      if (type !== 'vbiz_push_subscription_changed' && type !== 'vbiz_owner_push_reregister') return
      markOwnerPushPending()
      syncAttempts.current = 0
      void run()
    }

    // Periodic keep-alive: re-save owner endpoint while backoffice is open.
    const keepAliveTimer = window.setInterval(() => {
      if (readNotificationPermission() !== 'granted') return
      if (!getNotificationPrefs().browserPush) return
      if (!isOwnerPushPending() && syncAttempts.current === 0) {
        // Quiet refresh every few minutes so rotated endpoints stay on the server.
        void syncOwnerPush()
        return
      }
      void run()
    }, 45000)

    window.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', onOnline)
    window.addEventListener(DASHBOARD_PUSH_PROMPT_EVENT, maybeOpen)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage)
    }

    return () => {
      cancelled = true
      window.clearTimeout(bootTimer)
      if (retryTimer) window.clearTimeout(retryTimer)
      if (keepAliveTimer) window.clearInterval(keepAliveTimer)
      window.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('online', onOnline)
      window.removeEventListener(DASHBOARD_PUSH_PROMPT_EVENT, maybeOpen)
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage)
      }
    }
  }, [maybeOpen, syncOwnerPush])

  const handleAllow = async () => {
    setBusy(true)
    setHint(null)
    try {
      const permission = await ensureNotificationPermission()
      window.dispatchEvent(new Event(NOTIFICATIONS_EVENT))
      if (permission === 'granted') {
        markOwnerPushPending()
        syncAttempts.current = 0
        const result = await syncOwnerPush()
        if (result.registered === 0) {
          // Token/SW race — keep retrying; do not require another backoffice visit later.
          window.setTimeout(() => void syncOwnerPush(), 1500)
          window.setTimeout(() => void syncOwnerPush(), 4000)
          window.setTimeout(() => void syncOwnerPush(), 10000)
        }
        markDashboardPushPromptSeenThisSession()
        setOpen(false)
        return
      }
      if (permission === 'unsupported') {
        setHint('This browser does not support notifications.')
        return
      }
      setHint(
        'Choose Allow on the browser prompt. If you already blocked this site, open the lock icon in the address bar and set Notifications to Allow, then tap Allow here again.'
      )
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-500 flex items-end justify-center bg-slate-950/50 p-4 sm:items-center">
      <div
        role="dialog"
        aria-labelledby="dash-push-title"
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#0d1222]"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-200">
            <Bell className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={closeForSession}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Not now"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <h2 id="dash-push-title" className="text-lg font-black text-slate-900 dark:text-white">
          {iosGuide ? 'Get alerts on your iPhone' : 'Allow notifications'}
        </h2>
        {iosGuide ? (
          <BackofficeAppInstall compact />
        ) : (
          <>
            <p className="mt-2 text-sm leading-relaxed font-medium text-slate-500 dark:text-slate-400">
              After you choose Allow once, alerts for <strong>your cards</strong> pop up on your lock screen and over
              other apps — even when vBiz Me is closed. You don&apos;t need to open the back office again.
            </p>
            {canInstall ? (
              <p className="mt-2 text-xs leading-relaxed font-semibold text-slate-500 dark:text-slate-400">
                Optional: install vBiz Me as an app for a Home Screen / taskbar icon. Alerts work either way.
              </p>
            ) : null}
          </>
        )}
        {hint ? (
          <p className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            {hint}
          </p>
        ) : null}
        {iosGuide ? (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={closeForSession}
              className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-black text-white hover:bg-amber-600"
            >
              Got it
            </button>
          </div>
        ) : (
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeForSession}
              className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              Not now
            </button>
            {canInstall ? (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
              >
                Install app
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAllow()}
              className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-black text-white hover:bg-amber-600 disabled:opacity-60"
            >
              {busy ? 'Asking browser…' : 'Allow notifications'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
