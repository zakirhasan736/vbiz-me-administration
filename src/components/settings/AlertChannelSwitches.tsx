'use client'

import {
  useGetOwnerAlertPrefsQuery,
  useUpdateOwnerAlertPrefsMutation,
  type OwnerAlertPrefs,
} from '@/redux/features/alertPrefs/alertPrefs.api'
import { cn } from '@/utils/cn'
import { Bell, Mail, MessageSquareText } from 'lucide-react'

const ROWS: Array<{ key: keyof OwnerAlertPrefs; label: string; hint: string; Icon: typeof Bell }> = [
  {
    key: 'push',
    label: 'Push notifications',
    hint: 'Lock-screen alerts on all your devices (use \u201cTurn off on this device\u201d above for just one).',
    Icon: Bell,
  },
  {
    key: 'email',
    label: 'Email alerts',
    hint: 'New contacts, returning customers, notes, 1-on-1s and wishes.',
    Icon: Mail,
  },
  {
    key: 'sms',
    label: 'Text messages',
    hint: '1-on-1 requests and confirmed times, and returning customers.',
    Icon: MessageSquareText,
  },
]

/**
 * Card owner switches for each alert channel. Off stops that channel for owner alerts on every
 * device; switch back on anytime. The bell in the Backoffice, sign-in codes and billing emails
 * are never switched off.
 */
export function AlertChannelSwitches() {
  const { data, isLoading, isError } = useGetOwnerAlertPrefsQuery()
  const [update, { isLoading: saving }] = useUpdateOwnerAlertPrefsMutation()

  return (
    <div
      data-testid="alert-channel-switches"
      className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/5"
    >
      <h2 className="font-black text-slate-900 dark:text-white">How you get alerts</h2>
      <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">
        Switch any channel off or back on. This is for your owner alerts only.
      </p>
      {isError ? (
        <p className="mt-3 text-sm font-semibold text-rose-600">Could not load your alert settings. Try again later.</p>
      ) : null}
      <ul className="mt-4 divide-y divide-slate-100 dark:divide-white/5">
        {ROWS.map(({ key, label, hint, Icon }) => {
          const on = data ? data[key] : true
          return (
            <li key={key} className="flex items-center gap-3 py-3">
              <Icon className="h-5 w-5 shrink-0 text-slate-500" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{label}</p>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{hint}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={label}
                disabled={isLoading || !data || saving}
                onClick={() => void update({ [key]: !on })}
                className={cn(
                  'relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60',
                  on ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-white/20'
                )}
              >
                <span
                  className={cn(
                    'absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all',
                    on ? 'left-6' : 'left-1'
                  )}
                />
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
        The bell in your Backoffice always shows every alert. Sign-in codes and billing emails always arrive.
      </p>
    </div>
  )
}
