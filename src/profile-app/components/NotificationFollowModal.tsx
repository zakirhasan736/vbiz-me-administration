'use client'

import { PopOnScreenTip } from '@/components/PopOnScreenTip'
import { isAndroidDevice } from '@/lib/push/iosPushGuidance'
import {
  DEFAULT_ANDROID_APK_URL,
  isMobileAppConnectedOnThisPhone,
  openPublicCardInMobileApp,
} from '@/lib/push/mobileAppHandOff'

import { isPushSupported, mapPushSubscribeError, subscribeToCard } from '@/lib/push/config'
import {
  canShowBrowserNotificationPrompt,
  clearIosPushIntent,
  IOS_CHROME_ALLOW_THEN_HOME_MESSAGE,
  IOS_PUSH_HOME_SCREEN_MESSAGE,
  isDesktopSafari,
  isIosChrome,
  markIosPushIntent,
  shouldShowAndroidHomeScreenBackupGuide,
  shouldShowIosHomeScreenPushGuide,
} from '@/lib/push/iosPushGuidance'
import {
  isSubscribedToCard,
  markNotificationDeclined,
  markNotificationSubscribed,
} from '@/lib/push/notificationRouting'
import { DEFAULT_BACKEND_NOTIFICATION_PREFERENCES } from '@/lib/push/preferenceMapping'
import { notify } from '@/lib/toast/toast'
import { IosPushHomeScreenSteps } from '@/profile-app/components/IosPushHomeScreenSteps'
import { isOwnCardOnThisDevice } from '@/profile-app/lib/pushNotifications'
import { ArrowRight, Bell, Check, Download, ShieldCheck, Smartphone, Sparkles, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'

type NotificationFollowModalProps = {
  isOpen: boolean
  onClose: () => void
  cardOwnerId?: string
  cardSlug: string
  ownerName?: string
  onSubscribed?: () => void
}

function isPushServiceGuidance(message: string) {
  return message.toLowerCase().includes('push service') || message.toLowerCase().includes('google services')
}

function readPushGuideFlags() {
  return {
    iosGuide: shouldShowIosHomeScreenPushGuide(),
    iosChrome: isIosChrome(),
    androidBackup: shouldShowAndroidHomeScreenBackupGuide(),
    canPromptAllow: canShowBrowserNotificationPrompt(),
    desktopSafari: isDesktopSafari(),
  }
}

/** Shared "Follow" enable-notifications popup — first visit, alert button, and post-save flows. */
export function NotificationFollowModal({
  isOpen,
  onClose,
  cardOwnerId = '91',
  cardSlug,
  ownerName = 'Michaelangelo Casanova',
  onSubscribed,
}: NotificationFollowModalProps) {
  const [showSuccess, setShowSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [iosGuide, setIosGuide] = useState(() => shouldShowIosHomeScreenPushGuide())
  const [iosChrome, setIosChrome] = useState(() => isIosChrome())
  const [androidBackup, setAndroidBackup] = useState(() => shouldShowAndroidHomeScreenBackupGuide())
  const [android] = useState(() => isAndroidDevice())
  const [mobileAppConnected, setMobileAppConnected] = useState(() => isMobileAppConnectedOnThisPhone())
  const [canPromptAllow, setCanPromptAllow] = useState(() => canShowBrowserNotificationPrompt())
  const [desktopSafari, setDesktopSafari] = useState(() => isDesktopSafari())
  const [prevOpen, setPrevOpen] = useState(isOpen)

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) {
      const flags = readPushGuideFlags()
      setShowSuccess(false)
      setError(null)
      setSubmitting(false)
      setIosGuide(flags.iosGuide)
      setIosChrome(flags.iosChrome)
      setAndroidBackup(flags.androidBackup)
      setCanPromptAllow(flags.canPromptAllow)
      setDesktopSafari(flags.desktopSafari)
    }
  }

  // Defense: if this browser already follows the card, skip the Enable prompt.
  useEffect(() => {
    if (!isOpen || !cardSlug.trim()) return
    let cancelled = false
    const timeout = window.setTimeout(() => {
      cancelled = true
    }, 2500)
    void isSubscribedToCard(cardSlug).then((subscribed) => {
      if (cancelled || !subscribed) return
      clearIosPushIntent(cardSlug)
      onClose()
    })
    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [isOpen, cardSlug, onClose])

  const handleSubscribe = async () => {
    setSubmitting(true)
    setError(null)

    try {
      // iPhone Safari/Chrome tab: keep Home Screen guide; may still show Allow when available.
      if (shouldShowIosHomeScreenPushGuide()) {
        markIosPushIntent(cardSlug)
        setIosGuide(true)
        await subscribeToCard({
          cardSlug,
          cardOwnerId,
          preferences: DEFAULT_BACKEND_NOTIFICATION_PREFERENCES,
        })
        // subscribeToCard returns only after Home Screen install + full subscribe.
      } else {
        if (!isPushSupported()) {
          throw new Error('This browser does not support push notifications.')
        }
        await subscribeToCard({
          cardSlug,
          cardOwnerId,
          preferences: DEFAULT_BACKEND_NOTIFICATION_PREFERENCES,
        })
      }

      clearIosPushIntent(cardSlug)
      markNotificationSubscribed(cardSlug)
      notify.success("You're subscribed! We'll notify you when this card is updated.")
      setShowSuccess(true)
      onSubscribed?.()
    } catch (subscribeError) {
      const mapped = mapPushSubscribeError(subscribeError)
      const message = mapped.message || 'Could not enable notifications.'
      const guideAlreadyShown =
        message === IOS_PUSH_HOME_SCREEN_MESSAGE || message === IOS_CHROME_ALLOW_THEN_HOME_MESSAGE
      if (guideAlreadyShown || shouldShowIosHomeScreenPushGuide()) {
        setIosGuide(true)
        markIosPushIntent(cardSlug)
        setError(guideAlreadyShown ? null : message)
      } else {
        setError(message)
        notify.error(message)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleDecline = () => {
    markNotificationDeclined(cardSlug)
    onClose()
  }

  const handleDone = () => {
    setShowSuccess(false)
    onClose()
  }

  const ownCard = isOpen && isOwnCardOnThisDevice(cardSlug)
  const firstName = ownerName.split(' ')[0] || ownerName

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="vbiz-modal-backdrop fixed inset-0 z-210 flex items-center justify-center px-[max(0.75rem,env(safe-area-inset-left,0px))] pt-[max(5dvh,env(safe-area-inset-top,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pb-[max(5dvh,env(safe-area-inset-bottom,0px))] backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            className="vbiz-modal-panel relative max-h-[90dvh] w-full max-w-sm overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border shadow-xl"
          >
            <div className="relative z-10 p-[1.2rem]">
              <button
                type="button"
                onClick={showSuccess ? handleDone : handleDecline}
                className="vbiz-modal-close absolute top-3 right-3 rounded-full border p-1.5 transition-all focus:outline-none"
              >
                <X size={16} />
              </button>

              {!showSuccess ? (
                <>
                  <div className="mt-1 mb-2 flex justify-center">
                    <div className="relative">
                      <div className="vbiz-pill-icon flex h-10 w-10 items-center justify-center rounded-xl border shadow-sm">
                        <Bell size={18} className="animate-bounce" />
                      </div>
                      <div className="vbiz-modal-icon-chip absolute -top-1 -right-1 rounded-full p-0.5 shadow-sm">
                        <Sparkles size={9} />
                      </div>
                    </div>
                  </div>

                  <div className="mb-3 text-center">
                    <h3 className="vbiz-modal-heading notranslate mb-1 text-xl font-bold tracking-tight">
                      Follow {firstName}
                    </h3>
                    <p className="vbiz-description text-xs leading-snug font-medium">
                      Customer alerts: updates to <span className="notranslate">{ownerName}</span>&apos;s card.
                    </p>
                  </div>

                  <div
                    data-testid="follow-owner-note"
                    className="vbiz-modal-row mb-3 rounded-xl border p-2 text-left text-[11px] leading-snug"
                  >
                    <p className="font-bold">{ownCard ? 'This is your card' : 'Is this your card?'}</p>
                    <p className="vbiz-description">
                      Contact saves, return visits and 1-on-1 requests go to your Back Office app, not here.{' '}
                      <a href="/settings/notifications" className="font-bold underline">
                        Open Back Office alerts
                      </a>
                    </p>
                  </div>

                  <div className="mb-3 space-y-1.5">
                    <div className="vbiz-modal-row flex items-center gap-2 rounded-xl border p-2">
                      <div className="vbiz-pill-icon flex h-5 w-5 items-center justify-center rounded-md border">
                        <ShieldCheck size={12} />
                      </div>
                      <span className="vbiz-description text-xs font-medium">Privacy Focused & Spam Free</span>
                    </div>
                    <div className="vbiz-modal-row flex items-center gap-2 rounded-xl border p-2">
                      <div className="vbiz-pill-icon flex h-5 w-5 items-center justify-center rounded-md border">
                        <Sparkles size={12} />
                      </div>
                      <span className="vbiz-description text-xs font-medium">Real-time Platform Updates</span>
                    </div>
                  </div>

                  {iosGuide ? (
                    <IosPushHomeScreenSteps className="mb-3" variant={iosChrome ? 'ios-chrome' : 'ios'} />
                  ) : desktopSafari ? (
                    <div className="vbiz-description mb-3 space-y-1.5 rounded-2xl border border-white/10 bg-black/20 p-3 text-left text-[12px] leading-relaxed">
                      <p className="font-semibold">Safari on this computer</p>
                      <ol className="list-decimal space-y-1.5 pl-5">
                        <li>
                          Tap Enable, then choose <strong>Allow</strong>
                        </li>
                        <li>
                          If nothing appears, open Safari → Settings → Websites → Notifications and allow this site
                        </li>
                      </ol>
                    </div>
                  ) : (
                    <div className="vbiz-description mb-3 space-y-1.5 rounded-2xl border border-white/10 bg-black/20 p-3 text-left text-[12px] leading-relaxed">
                      <p className="font-semibold">Windows, Chrome, or Edge</p>
                      <ol className="list-decimal space-y-1.5 pl-5">
                        <li>
                          Tap Enable, then choose <strong>Allow</strong>
                        </li>
                        <li>
                          If nothing appears, open the lock icon in the address bar and set Notifications to Allow
                        </li>
                      </ol>
                    </div>
                  )}
                  {androidBackup && !iosGuide ? (
                    <IosPushHomeScreenSteps className="mb-3" variant="android-backup" />
                  ) : null}

                  {error ? (
                    <div className="mb-2 space-y-1 text-center" role="alert">
                      <p className="text-xs text-red-400">{error}</p>
                      {isPushServiceGuidance(error) ? (
                        <p className="vbiz-description text-[10px] leading-relaxed opacity-80">
                          Still stuck? Open DevTools → Application → Clear site data for this origin, then retry in
                          Chrome.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {android && cardSlug ? (
                    <div
                      data-testid="android-native-app-card"
                      className="mb-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
                          <Smartphone size={14} /> Android Mobile App (Recommended)
                        </p>
                        {mobileAppConnected ? (
                          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            Browser push paused
                          </span>
                        ) : null}
                      </div>
                      <p className="vbiz-description mt-1 text-[11px] leading-snug">
                        Get instant lock-screen &amp; floating alerts in <strong>vBiz Me Connects</strong> without
                        browser spam warnings. Opening the app automatically pauses browser push on this phone.
                      </p>
                      <div className="mt-2.5 flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void openPublicCardInMobileApp(cardSlug).then(() => {
                              setMobileAppConnected(true)
                              markNotificationSubscribed(cardSlug)
                            })
                          }}
                          className="vbiz-btn vbiz-modal-btn-primary flex w-full items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold shadow-sm transition-all active:scale-[0.98]"
                        >
                          <Smartphone size={14} /> Open in vBiz Me Connects &amp; Pause Browser Push
                        </button>
                        <a
                          href={DEFAULT_ANDROID_APK_URL}
                          download="vBiz-Me-Connects-Release.apk"
                          className="vbiz-modal-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-full border py-2 text-xs font-bold transition-all"
                        >
                          <Download size={14} /> Install Android App (APK)
                        </a>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (iosGuide) markIosPushIntent(cardSlug)
                        void handleSubscribe()
                      }}
                      disabled={submitting}
                      className="vbiz-btn vbiz-modal-btn-primary group flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-bold shadow-sm transition-all active:scale-[0.98] disabled:opacity-60"
                    >
                      {submitting
                        ? 'Enabling…'
                        : iosGuide
                          ? iosChrome || canPromptAllow
                            ? 'Allow in Chrome / browser'
                            : "I've added it — Enable"
                          : android
                            ? 'Or Enable Browser / PWA Notifications'
                            : 'Enable Notifications'}
                      <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDecline}
                      className="vbiz-modal-btn-secondary w-full rounded-full py-2.5 text-sm font-bold transition-all"
                    >
                      Not Now
                    </button>
                    {!android && cardSlug ? (
                      <button
                        type="button"
                        onClick={() => {
                          void openPublicCardInMobileApp(cardSlug).then(() => {
                            setMobileAppConnected(true)
                          })
                        }}
                        className="vbiz-modal-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-full border py-2.5 text-xs font-bold transition-all"
                      >
                        Open in vBiz Me Connects App
                      </button>
                    ) : null}
                  </div>

                  <div className="vbiz-modal-row mt-3 rounded-xl border p-2 text-left">
                    <p className="vbiz-description text-[11px] leading-snug font-semibold">
                      Account SMS from vBiz Me LLC
                    </p>
                    <ul className="vbiz-description mt-1 list-disc space-y-0.5 pl-4 text-[11px] leading-snug font-medium">
                      <li>
                        Following this card does not send a text. Msg & data rates may apply to other account texts.
                      </li>
                      <li>Reply STOP to opt out or HELP for help. Consent is not required to buy.</li>
                    </ul>
                    <p className="mt-1.5 text-[11px] font-semibold">
                      <a
                        href="https://www.vbizme.com/privacy-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="vbiz-description underline"
                      >
                        Privacy Policy
                      </a>
                      <span className="vbiz-description"> · </span>
                      <a
                        href="https://www.vbizme.com/terms-and-conditions"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="vbiz-description underline"
                      >
                        Terms & Conditions
                      </a>
                    </p>
                  </div>

                  <p className="vbiz-pin mt-2.5 text-center text-[10px] font-semibold tracking-wider uppercase opacity-80">
                    {iosGuide
                      ? iosChrome
                        ? 'Try Allow in Chrome • Then Home Screen required'
                        : 'iPhone: Home Screen required'
                      : androidBackup
                        ? 'Tap Enable to Allow • Home Screen optional backup'
                        : desktopSafari
                          ? 'Safari 16.4+ • Choose Allow when asked'
                          : 'Works in Chrome, Edge, Firefox, Safari, Android & desktop'}
                  </p>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-[1.6rem] text-center">
                  <motion.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="mb-3 flex h-20 w-20 items-center justify-center rounded-full border border-green-500/20 bg-green-500/10 text-green-500"
                  >
                    <Check size={36} strokeWidth={3} />
                  </motion.div>
                  <h3 className="vbiz-modal-heading mb-1 text-xl font-bold">You&apos;re All Set!</h3>
                  <p className="vbiz-description mb-3 text-sm font-medium">
                    We&apos;ll notify you the moment an update is published.
                  </p>
                  {androidBackup ? <IosPushHomeScreenSteps className="mb-3 w-full" variant="android-backup" /> : null}
                  {/* Wishes and replies also pop up over the screen once this phone allows it. */}
                  {android ? <PopOnScreenTip platform="android" appName="Chrome" className="mb-3 w-full" /> : null}
                  <button
                    type="button"
                    onClick={handleDone}
                    className="vbiz-modal-btn-primary w-full rounded-full py-2.5 text-sm font-bold transition-all"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
