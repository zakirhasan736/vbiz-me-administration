'use client'

import { BackofficeAppInstall } from '@/components/BackofficeAppInstall'
import { ChromeAlwaysAllowTip } from '@/components/BackofficeInstallNudge'
import { PopOnScreenTip } from '@/components/PopOnScreenTip'
import { AlertChannelSwitches } from '@/components/settings/AlertChannelSwitches'
import {
  activateDashboardPush,
  deactivateDashboardPush,
  getNotificationPrefs,
  NOTIFICATIONS_EVENT,
} from '@/lib/notifications'
import {
  isAndroidDevice,
  isIosDevice,
  readNotificationPermission,
  shouldShowIosHomeScreenPushGuide,
} from '@/lib/push/iosPushGuidance'
import { clearMobileAppConnectedOnThisPhone, isMobileAppConnectedOnThisPhone } from '@/lib/push/mobileAppHandOff'
import { directlyOwnedIds, sendOwnerTestPush } from '@/lib/push/registerOwnerPush'
import { getReadyRegistration, isOwnerPushDevice, pausePushForWorker } from '@/profile-app/lib/pushNotifications'
import { useAuth } from '@/providers/AuthProvider'
import { useGetProfilesQuery } from '@/redux/features/profiles/profiles.api'
import { cn } from '@/utils/cn'
import { AlertTriangle, Bell, CheckCircle2, Monitor, Shield, Smartphone } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

export default function NotificationsSettings() {
  const { user } = useAuth()
  const { data: profilesResult } = useGetProfilesQuery({ scope: 'owned', status: 'all', skip: 0, limit: 500 })
  const ownedIds = useMemo(
    () => directlyOwnedIds(profilesResult?.items ?? [], user?.uid),
    [profilesResult?.items, user?.uid]
  )

  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>('default')
  const [hasSub, setHasSub] = useState(false)
  const [isOwner, setIsOwner] = useState(false)
  const [busy, setBusy] = useState(false)
  const [testResult, setTestResult] = useState<string | null>(null)
  const [iosGuide, setIosGuide] = useState(false)
  const [pushOn, setPushOn] = useState(true)
  const [confirmOff, setConfirmOff] = useState(false)
  const [android, setAndroid] = useState(false)
  const [ios, setIos] = useState(false)
  const [mobileAppActive, setMobileAppActive] = useState(false)

  useEffect(() => {
    let cancelled = false
    // Device checks are browser-only; read them after mount (async, so no render cascade).
    void (async () => {
      const reg = await getReadyRegistration()
      const sub = await reg?.pushManager.getSubscription()
      if (cancelled) return
      setPerm(readNotificationPermission())
      setIosGuide(shouldShowIosHomeScreenPushGuide())
      setAndroid(isAndroidDevice())
      setIos(isIosDevice())
      setIsOwner(isOwnerPushDevice())
      setPushOn(getNotificationPrefs().browserPush)
      setHasSub(Boolean(sub))
      setMobileAppActive(isMobileAppConnectedOnThisPhone())
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const refresh = async () => {
    setPerm(readNotificationPermission())
    const reg = await getReadyRegistration()
    const sub = await reg?.pushManager.getSubscription()
    setHasSub(Boolean(sub))
    setIsOwner(isOwnerPushDevice())
    setPushOn(getNotificationPrefs().browserPush)
    setMobileAppActive(isMobileAppConnectedOnThisPhone())
    window.dispatchEvent(new Event(NOTIFICATIONS_EVENT))
  }

  const handleAllow = async () => {
    setBusy(true)
    setTestResult(null)
    try {
      clearMobileAppConnectedOnThisPhone()
      // Same path as the bell: saves the preference, asks for permission if needed, clears the
      // worker pause and registers this device for owner alerts.
      await activateDashboardPush()
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  const handleUnsubscribe = async () => {
    setBusy(true)
    try {
      await deactivateDashboardPush()
      await pausePushForWorker()
      const reg = await getReadyRegistration()
      const sub = await reg?.pushManager.getSubscription()
      await sub?.unsubscribe()
      await refresh()
    } finally {
      setBusy(false)
      setConfirmOff(false)
    }
  }

  const handleTest = async () => {
    setBusy(true)
    setTestResult(null)
    const res = await sendOwnerTestPush(8)
    setTestResult(
      res.ok
        ? `Test scheduled — lock your phone or switch to another app in ~${res.delaySeconds}s. If it only shows in the notification bar, see "Make alerts pop up over the screen" below.`
        : res.message
    )
    setBusy(false)
  }

  const status =
    mobileAppActive || (perm === 'granted' && pushOn && hasSub && isOwner)
      ? 'ready'
      : perm === 'denied'
        ? 'blocked'
        : perm === 'unsupported'
          ? 'unsupported'
          : 'needs-action'

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 pb-20">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-200">
          <Bell className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Notifications</h1>
          <p className="text-sm font-medium text-slate-500">Lock-screen alerts for your cards only</p>
        </div>
      </div>

      {/* Status card */}
      <div
        className={cn(
          'rounded-3xl border p-5',
          status === 'ready'
            ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10'
            : status === 'blocked'
              ? 'border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10'
              : 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10'
        )}
      >
        <div className="flex items-start gap-3">
          {status === 'ready' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
          ) : status === 'blocked' ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 text-red-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
          )}
          <div>
            <p className="font-black text-slate-900 dark:text-white">
              {mobileAppActive
                ? 'vBiz Me Connects Mobile App Active (Browser Push Paused)'
                : status === 'ready'
                  ? 'This device is ready'
                  : status === 'blocked'
                    ? 'Notifications blocked'
                    : status === 'unsupported'
                      ? 'This browser can’t show notifications'
                      : iosGuide
                        ? 'Add to Home Screen first'
                        : perm === 'granted'
                          ? 'Alerts are off on this device'
                          : 'Allow notifications'}
            </p>
            <p className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300">
              {mobileAppActive
                ? `Your vBiz Me Connects mobile app is connected for ${ownedIds.length} card${ownedIds.length === 1 ? '' : 's'}. Browser push notifications are automatically paused on this phone so you don't receive duplicates.`
                : status === 'ready'
                  ? `Receiving owner alerts for ${ownedIds.length} card${ownedIds.length === 1 ? '' : 's'}. Shows on lock screen even when the app is closed.`
                  : status === 'blocked'
                    ? 'Open browser/site settings → Notifications → Allow for vBiz Me, then return here.'
                    : status === 'unsupported'
                      ? 'Open vBiz Me in Chrome, Edge, Safari or Firefox (on iPhone, from the Home Screen icon) to get alerts.'
                      : perm === 'granted'
                        ? 'Notifications are allowed in your browser, but this device is not receiving vBiz Me alerts. Turn them back on below.'
                        : iosGuide
                          ? 'On iPhone/iPad, Web Push only works after you add vBiz Me to the Home Screen and open it from the icon.'
                          : 'Tap Allow so owner alerts (viewer return, contact saved, 1-on-1, notes) reach your lock screen.'}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {status === 'needs-action' && !iosGuide && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAllow()}
              className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-black text-white hover:bg-amber-600 disabled:opacity-60"
            >
              {busy ? 'Working…' : perm === 'granted' ? 'Turn alerts back on' : 'Allow notifications'}
            </button>
          )}
          {status === 'ready' && !confirmOff && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmOff(true)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
            >
              Turn off on this device
            </button>
          )}
          {status === 'ready' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleTest()}
              className="rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-bold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
            >
              Send test alert
            </button>
          )}
        </div>
        {confirmOff && (
          <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-white/5">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Turn off all vBiz Me alerts on this device?
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              This stops your owner alerts and updates from cards you follow on this browser. Your other devices keep
              getting alerts. You can turn them back on here anytime.
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleUnsubscribe()}
                className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-black text-white disabled:opacity-60 dark:bg-white dark:text-slate-900"
              >
                {busy ? 'Turning off…' : 'Turn off'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOff(false)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 dark:border-white/10 dark:text-slate-200"
              >
                Keep alerts on
              </button>
            </div>
          </div>
        )}
        {testResult && <p className="mt-3 text-xs font-semibold text-slate-600 dark:text-slate-300">{testResult}</p>}
      </div>

      {/* Email / text / push on-off switches for all owner alerts */}
      <AlertChannelSwitches />

      {/* Back-office Home Screen app (required on iPhone/iPad, recommended on Android) */}
      <BackofficeAppInstall />
      {android ? <ChromeAlwaysAllowTip /> : null}
      {android ? <PopOnScreenTip platform="android" /> : ios && !iosGuide ? <PopOnScreenTip platform="ios" /> : null}

      {/* Isolation + multi-device */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/5">
        <div className="mb-3 flex items-center gap-2">
          <Shield className="h-5 w-5 text-slate-500" />
          <h2 className="font-black text-slate-900 dark:text-white">Your cards only</h2>
        </div>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          This device receives owner alerts only for cards you personally own ({ownedIds.length} card
          {ownedIds.length === 1 ? '' : 's'}). Corporate parents do not get member-card alerts, and members do not get
          parent-card alerts.
        </p>
        <div className="mt-4 flex items-center gap-4 text-xs font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Smartphone className="h-3.5 w-3.5" /> Mobile
          </span>
          <span className="inline-flex items-center gap-1">
            <Monitor className="h-3.5 w-3.5" /> Desktop
          </span>
          <span>Each device has its own subscription. Allow on every phone/tablet/computer you use.</span>
        </div>
      </div>

      {/* Owner events */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/5">
        <h2 className="mb-3 font-black text-slate-900 dark:text-white">Owner alerts you receive</h2>
        <ul className="space-y-2 text-sm font-medium text-slate-600 dark:text-slate-300">
          <li>• Viewer returns to your card</li>
          <li>• Someone saves your contact</li>
          <li>• New 1-on-1 request</li>
          <li>• Notes or schedule activity</li>
          <li>• Meeting / time confirmed</li>
          <li>• Other operational owner events</li>
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          All sent with urgency: high so they appear on the lock screen and over other apps. Customer public-card
          follows are separate and controlled by the visitor.
        </p>
      </div>
    </div>
  )
}
