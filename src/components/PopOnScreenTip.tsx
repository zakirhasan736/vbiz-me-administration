'use client'

import { MonitorSmartphone } from 'lucide-react'

type Props = { platform: 'android' | 'ios'; className?: string }

/**
 * Whether an alert slides down over the app in use (a "heads-up" banner, like WhatsApp) is a phone
 * setting per app. Websites cannot change it: Android gives website/Home Screen app alerts a
 * category that goes to the lock screen and notification bar but does not pop up until the owner
 * turns "Pop on screen" on once. iPhone shows banners unless they were turned off.
 */
export function PopOnScreenTip({ platform, className = '' }: Props) {
  return (
    <div
      data-testid={`pop-on-screen-tip-${platform}`}
      className={`rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sky-950 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100 ${className}`}
    >
      <p className="flex items-center gap-1.5 text-sm font-black">
        <MonitorSmartphone className="h-4 w-4" /> Make alerts pop up over the screen
      </p>
      {platform === 'android' ? (
        <>
          <p className="mt-1 text-xs font-medium">
            Android only slides an alert over the app you&apos;re using (like WhatsApp) when that alert type is set to
            pop up. It&apos;s a one-time setting on each phone:
          </p>
          <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-xs font-medium">
            <li>
              Pull down the notification bar and <strong>press and hold</strong> a vBiz Me alert (send a test alert if
              there isn&apos;t one).
            </li>
            <li>
              Tap the <strong>⚙ settings</strong> icon, then the alert&apos;s category.
            </li>
            <li>
              Choose <strong>Alerting</strong> (not Silent) and turn on <strong>Pop on screen</strong>. On Samsung:{' '}
              <strong>Alert</strong> and <strong>Show as pop-up</strong>.
            </li>
          </ol>
          <p className="mt-1.5 text-xs font-medium">
            Or go to Settings → Apps → <strong>Backoffice</strong> (or <strong>Chrome</strong> if you use the browser) →
            Notifications. Every alert after that pops up, then stays in the notification bar.
          </p>
        </>
      ) : (
        <>
          <p className="mt-1 text-xs font-medium">
            iPhone shows alerts as a banner over the app you&apos;re using unless banners were turned off. Check once:
          </p>
          <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-xs font-medium">
            <li>
              Settings → Notifications → <strong>Backoffice</strong>.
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
