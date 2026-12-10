'use client'

import {
  fetchPushStatus,
  getNotificationPermission,
  unsubscribeFromCard,
  updateCardBackendPreferences,
} from '@/lib/push/config'
import { clearNotificationDeclinedForCard } from '@/lib/push/notificationExperience'
import {
  BACKEND_NOTIFICATION_PREFERENCE_OPTIONS,
  DEFAULT_BACKEND_NOTIFICATION_PREFERENCES,
  type BackendNotificationPreferenceKey,
  type BackendNotificationPreferences,
} from '@/lib/push/preferenceMapping'
import { invalidateCardPushStatus } from '@/lib/push/pushStatusCache'
import { notify } from '@/lib/toast/toast'
import { ProfileModalShell } from '@/profile-app/components/ProfileModalShell'
import { clearFollowState } from '@/profile-app/lib/pushNotifications'
import { Bell, BellOff, BellRing, Loader2, Save, X } from 'lucide-react'
import { useEffect, useState } from 'react'

function missingPushSubscription(message: string) {
  return /subscription not found|no browser push subscription|enable notifications first/i.test(message)
}

function openAllowPopup(cardSlug: string, onReEnable?: () => void) {
  clearFollowState(cardSlug)
  invalidateCardPushStatus(cardSlug)
  onReEnable?.()
}

export const NotificationSettingsModal = ({
  isOpen,
  onClose,
  cardSlug = 'preview',
  onReEnable,
}: {
  isOpen: boolean
  onClose: () => void
  cardSlug?: string
  /** Called when the user wants to re-enable after unfollowing (opens the enable popup). */
  onReEnable?: () => void
}) => {
  const [preferences, setPreferences] = useState<BackendNotificationPreferences>(
    () => DEFAULT_BACKEND_NOTIFICATION_PREFERENCES
  )
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [unfollowing, setUnfollowing] = useState(false)
  const [unfollowed, setUnfollowed] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const togglePreference = (pref: BackendNotificationPreferenceKey) => {
    setPreferences((prev) => ({ ...prev, [pref]: !prev[pref] }))
  }

  useEffect(() => {
    if (!isOpen) return
    let cancelled = false

    const load = async () => {
      if (getNotificationPermission() !== 'granted') {
        openAllowPopup(cardSlug, onReEnable)
        return
      }
      setUnfollowed(false)
      setLoading(true)
      setError(null)
      setMessage(null)
      try {
        const status = await fetchPushStatus(cardSlug)
        if (cancelled) return
        if (status.backendPreferences) {
          setPreferences(status.backendPreferences)
        } else {
          setPreferences(DEFAULT_BACKEND_NOTIFICATION_PREFERENCES)
        }
      } catch {
        if (!cancelled) setPreferences(DEFAULT_BACKEND_NOTIFICATION_PREFERENCES)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isOpen, cardSlug, onReEnable])

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const result = await updateCardBackendPreferences(cardSlug, preferences)
      setPreferences(result.preferences)
      const successMessage = result.message
      setMessage(successMessage)
      notify.success(successMessage)
    } catch (e) {
      const failureMessage = e instanceof Error ? e.message : 'Could not save your notification preferences.'
      if (missingPushSubscription(failureMessage) && getNotificationPermission() !== 'granted') {
        openAllowPopup(cardSlug, onReEnable)
        return
      }
      setError(failureMessage)
      notify.error(failureMessage)
    } finally {
      setSaving(false)
    }
  }

  const handleUnfollow = async () => {
    setUnfollowing(true)
    setError(null)
    setMessage(null)
    try {
      await unsubscribeFromCard(cardSlug)
      setUnfollowed(true)
      notify.success('You unfollowed this card. Notifications are turned off.')
    } catch (e) {
      const failureMessage = e instanceof Error ? e.message : 'Could not unfollow this card.'
      setError(failureMessage)
      notify.error(failureMessage)
    } finally {
      setUnfollowing(false)
    }
  }

  const handleReEnable = () => {
    clearNotificationDeclinedForCard(cardSlug)
    if (onReEnable) {
      onReEnable()
    } else {
      onClose()
    }
  }

  return (
    <ProfileModalShell
      key={cardSlug}
      isOpen={isOpen}
      onClose={onClose}
      backdropClassName="vbiz-modal-backdrop fixed inset-0 z-100 flex items-center justify-center px-[max(0.75rem,env(safe-area-inset-left,0px))] pt-[max(5dvh,env(safe-area-inset-top,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pb-[max(5dvh,env(safe-area-inset-bottom,0px))] backdrop-blur-md"
      panelClassName="relative flex max-h-[90dvh] w-full flex-col overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border shadow-2xl sm:max-w-sm"
    >
      <div className="relative flex min-h-0 w-full max-w-sm flex-1 flex-col overflow-y-auto p-4 sm:max-w-none sm:p-[1.2rem]">
        <button
          type="button"
          onClick={onClose}
          className="vbiz-modal-close absolute top-4 right-4 z-10 flex h-8 w-8 items-center justify-center rounded-full border transition-all active:scale-95"
          aria-label="Close notification settings"
        >
          <X size={16} />
        </button>

        {unfollowed ? (
          <div className="flex min-h-full flex-col items-center justify-center gap-4 text-center">
            <div className="vbiz-modal-icon-chip flex h-14 w-14 items-center justify-center rounded-full">
              <BellOff size={24} />
            </div>
            <div className="flex flex-col gap-1.5">
              <h2 className="vbiz-modal-heading text-xl font-bold">Notifications turned off</h2>
              <p className="vbiz-description text-sm">
                You won&apos;t get updates for this card anymore. You can re-enable them anytime.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={handleReEnable}
                className="vbiz-modal-btn-primary vbiz-btn flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-bold transition-all active:scale-[0.98]"
                data-role="primary"
              >
                <BellRing size={16} /> Re-enable Notifications
              </button>
              <button
                type="button"
                onClick={onClose}
                className="vbiz-modal-btn-secondary vbiz-btn w-full rounded-full py-2.5 text-sm font-medium transition-all active:scale-[0.98]"
                data-role="secondary"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <div className="flex min-h-full flex-col gap-4 sm:min-h-0">
            <div className="flex shrink-0 flex-col gap-1.5 pr-10">
              <div className="flex items-center gap-2.5">
                <div className="vbiz-modal-icon-chip flex h-8 w-8 items-center justify-center rounded-full">
                  <Bell size={16} />
                </div>
                <h2 className="vbiz-modal-heading text-xl font-bold">Notification Settings</h2>
              </div>
              <p className="vbiz-description text-md">Choose what to get notified about:</p>
            </div>

            <div className="vbiz-modal-row text-md flex min-h-0 w-full flex-1 flex-col justify-between gap-0 rounded-xl p-3 font-medium">
              {loading ? (
                <div className="vbiz-description flex flex-1 items-center justify-center py-5">
                  <Loader2 size={20} className="vbiz-pin animate-spin" />
                </div>
              ) : (
                BACKEND_NOTIFICATION_PREFERENCE_OPTIONS.map((p) => (
                  <label key={p.id} className="flex min-h-9 cursor-pointer items-center gap-2.5 py-0.5">
                    <input
                      type="checkbox"
                      checked={preferences[p.id]}
                      onChange={() => togglePreference(p.id)}
                      className="rounded border-(--vbiz-border) bg-(--vbiz-surface) text-(--vbiz-accent) focus:ring-(--vbiz-accent)"
                    />
                    <span className="leading-snug">{p.label}</span>
                  </label>
                ))
              )}
            </div>

            {(message || error) && (
              <div className="flex shrink-0 flex-col gap-1.5">
                {message ? <p className="text-xs text-green-500">{message}</p> : null}
                {error ? (
                  <p className="text-xs text-red-400" role="alert">
                    {error}
                  </p>
                ) : null}
              </div>
            )}

            <div className="mt-auto flex shrink-0 flex-col gap-2.5">
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="vbiz-modal-btn-primary vbiz-btn flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-bold transition-all active:scale-[0.98] disabled:opacity-60"
                data-role="primary"
              >
                <Save size={16} /> {saving ? 'Saving…' : 'Save Preferences'}
              </button>
              <button
                type="button"
                onClick={() => void handleUnfollow()}
                disabled={unfollowing}
                className="w-full rounded-full border border-red-500/30 bg-red-500/10 py-2.5 text-sm font-medium text-red-300 transition-all hover:bg-red-500/20 disabled:opacity-60"
              >
                {unfollowing ? 'Unfollowing…' : 'Unfollow This Card'}
              </button>
            </div>
          </div>
        )}
      </div>
    </ProfileModalShell>
  )
}
