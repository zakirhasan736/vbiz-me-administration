'use client'

import { isXiaomiDevice } from '@/lib/push/iosPushGuidance'
import { MonitorSmartphone } from 'lucide-react'
import { useSyncExternalStore } from 'react'

type Props = {
  platform: 'android' | 'ios'
  className?: string
  /** App the alerts come from: "Backoffice" (owner Home Screen app) or the card's name for visitors. */
  appName?: string
}

const noSubscribe = () => () => {}

/**
 * Whether an alert slides down over the app in use (a floating / heads-up banner, like WhatsApp) is
 * a phone setting per app. Websites cannot change it. Android gives website and Home Screen app
 * alerts a category that reaches the lock screen and notification bar but does not pop up until it
 * is turned on once. Xiaomi / Redmi / POCO (MIUI, HyperOS) keep "Floating notifications" off per app
 * by default. iPhone shows banners unless they were turned off.
 */
export function PopOnScreenTip({ platform, className = '', appName = 'Backoffice' }: Props) {
  const xiaomi = useSyncExternalStore(noSubscribe, isXiaomiDevice, () => false)
  return (
    <div
      data-testid={`pop-on-screen-tip-${platform}`}
      className={`rounded-2xl border border-sky-200 bg-sky-50 p-3 text-left text-sky-950 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100 ${className}`}
    >
      <p className="flex items-center gap-1.5 text-sm font-black">
        <MonitorSmartphone className="h-4 w-4" /> Make alerts pop up over the screen
      </p>
      {platform === 'android' ? (
        <>
          <p className="mt-1 text-xs font-medium">
            Your alerts already reach the lock screen and the notification bar. To also see them slide over the app
            you&apos;re using (like WhatsApp), turn this on once on this phone. A website can&apos;t switch it on for
            you.
          </p>
          {xiaomi ? (
            <div data-testid="pop-on-screen-tip-xiaomi">
              <p className="mt-1.5 text-xs font-black">Xiaomi, Redmi or POCO</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-xs font-medium">
                <li>
                  Open <strong>Settings → Notifications &amp; status bar → App notifications</strong>.
                </li>
                <li>
                  Tap <strong>{appName}</strong> (or <strong>Chrome</strong> if you use the browser).
                </li>
                <li>
                  Turn on <strong>Floating notifications</strong> and <strong>Lock screen notifications</strong>.
                </li>
                <li>
                  Under the alert categories, tap the <strong>vbizme.com</strong> one and turn on{' '}
                  <strong>Floating notifications</strong> there too.
                </li>
              </ol>
            </div>
          ) : null}
          <p className="mt-1.5 text-xs font-black">{xiaomi ? 'Other phones' : 'Most Android phones'}</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-xs font-medium">
            <li>
              Pull down the notification bar and <strong>press and hold</strong> a vBiz Me alert.
            </li>
            <li>
              Tap the <strong>⚙ settings</strong> icon, then the alert&apos;s category.
            </li>
            <li>
              Choose <strong>Alerting</strong> (not Silent) and turn on <strong>Pop on screen</strong>. Samsung:{' '}
              <strong>Alert</strong> + <strong>Show as pop-up</strong>. Xiaomi, Redmi, POCO, Oppo, Realme, OnePlus,
              Vivo: <strong>Floating notifications</strong> / <strong>Banners</strong>.
            </li>
          </ol>
          <p className="mt-1.5 text-xs font-medium">
            Or Settings → Apps → <strong>{appName}</strong> (or <strong>Chrome</strong>) → Notifications. Every alert
            after that pops up, then stays in the notification bar.
          </p>
        </>
      ) : (
        <>
          <p className="mt-1 text-xs font-medium">
            iPhone shows alerts as a banner over the app you&apos;re using unless banners were turned off. Check once:
          </p>
          <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-xs font-medium">
            <li>
              Settings → Notifications → <strong>{appName}</strong>.
            </li>
            <li>
              Turn on <strong>Banners</strong>. Set Banner Style to <strong>Persistent</strong> so it stays until you
              swipe it.
            </li>
            <li>
              Set Notification Grouping and Scheduled Summary so alerts arrive <strong>immediately</strong>, and check
              Focus / Do Not Disturb isn&apos;t on.
            </li>
          </ol>
        </>
      )}
    </div>
  )
}
