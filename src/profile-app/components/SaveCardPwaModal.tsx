'use client'

import { isVideoUrl } from '@/lib/mediaUrl'
import { buildProfileIconPath, buildProfilePath } from '@/lib/profileRoutes'
import {
  DEFAULT_ANDROID_APK_URL,
  isMobileAppConnectedOnThisPhone,
  openPublicCardInMobileApp,
  recordDeferredCardInstallHandoff,
} from '@/lib/push/mobileAppHandOff'
import {
  getPwaBadgeCountSnapshot,
  getServerPwaBadgeCountSnapshot,
  subscribePwaBadgeCount,
} from '@/lib/push/pwaBadgeCount'
import { directlyOwnedIds } from '@/lib/push/registerOwnerPush'
import type { PwaInstallSurface } from '@/lib/pwa/pwaInstallEnv'
import { resolvePwaInstallPreviewIconUrl } from '@/lib/pwa/resolvePublicCardPwa'
import { ProfileModalShell } from '@/profile-app/components/ProfileModalShell'
import { openCardInSafari, usePwaInstall } from '@/profile-app/hooks/usePwaInstall'
import { useProfileDisplay } from '@/profile-app/lib/profileDisplayContext'
import { useAuth } from '@/providers/AuthProvider'
import { useGetProfilesQuery } from '@/redux/features/profiles/profiles.api'
import { useGetAboutMeQuery } from '@/redux/features/sections/aboutMe.api'
import {
  Check,
  Cloud,
  Download,
  Home,
  Loader2,
  Lock,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'

type SaveCardPwaModalProps = {
  isOpen: boolean
  onClose: () => void
  ownerName?: string
  avatarUrl?: string | null
  cardSlug?: string
  contactJustSaved?: boolean
}

function asStillPreviewUrl(url?: string | null): string {
  const value = url?.trim() || ''
  if (!value || isVideoUrl(value)) return ''
  return value
}

export function SaveCardPwaModal({
  isOpen,
  onClose,
  ownerName,
  cardSlug,
  contactJustSaved = false,
}: SaveCardPwaModalProps) {
  const { isInstalled, isAndroid, surface, installing, promptInstall } = usePwaInstall()
  const { seo, avatarImageUrl, homeMedia, field, cardOwnerId } = useProfileDisplay()
  const [installMessage, setInstallMessage] = useState<string | null>(null)
  const [nativeAdded, setNativeAdded] = useState(false)
  const [offlineReady, setOfflineReady] = useState(false)
  const [cacheChecking, setCacheChecking] = useState(false)
  const [mobileAppConnected, setMobileAppConnected] = useState(() => isMobileAppConnectedOnThisPhone())
  const added = isInstalled || nativeAdded

  const profileId = cardOwnerId?.trim() || ''
  // Card owners used to add their own public card to the Home Screen expecting owner alerts.
  // That icon is the customer app (follower alerts only), so tell a signed-in owner where to go.
  const { user } = useAuth()
  const { data: myProfiles } = useGetProfilesQuery(
    { scope: 'owned', status: 'all', skip: 0, limit: 500 },
    { skip: !isOpen || !profileId || !user?.uid }
  )
  const viewerOwnsCard = Boolean(
    profileId && user?.uid && directlyOwnedIds(myProfiles?.items ?? [], user.uid).includes(profileId)
  )
  const { data: aboutMe } = useGetAboutMeQuery(profileId, {
    skip: !isOpen || !profileId,
  })

  const label = ownerName?.trim() || 'this card'
  const profileFieldUrl = field('Profile Image/Video').customValue
  const aboutMeFieldUrl = field('About Me').customValue
  const aboutMeFeaturedUrl = aboutMe?.items?.find((item) => asStillPreviewUrl(item.featuredImage))?.featuredImage || ''
  const iconSrc = useMemo(() => {
    const slug = cardSlug?.trim() || ''
    // Prefer this card's SEO / Home Screen + own portrait — never the prop avatar alone
    // (linked cards often still carry the corporate owner's seeded avatar).
    const profileStill =
      asStillPreviewUrl(homeMedia.profileMedia) ||
      asStillPreviewUrl(profileFieldUrl) ||
      asStillPreviewUrl(avatarImageUrl)
    const seoStill = asStillPreviewUrl(seo?.seoImage)
    return resolvePwaInstallPreviewIconUrl({
      pwaHomeScreenIconUrl: seo?.pwaHomeScreenIconUrl || seoStill,
      profileImageUrl: profileStill,
      aboutMeImageUrl: asStillPreviewUrl(aboutMeFeaturedUrl) || asStillPreviewUrl(aboutMeFieldUrl),
      fallbackIconPath: slug ? buildProfileIconPath(slug, 192) : '/favicon.ico',
    })
  }, [
    aboutMeFeaturedUrl,
    aboutMeFieldUrl,
    avatarImageUrl,
    cardSlug,
    homeMedia.profileMedia,
    profileFieldUrl,
    seo?.pwaHomeScreenIconUrl,
    seo?.seoImage,
  ])

  useEffect(() => {
    if (!isOpen || !cardSlug?.trim() || typeof window === 'undefined' || !('caches' in window)) return
    const path = buildProfilePath(cardSlug.trim())
    let cancelled = false

    const checkOfflineReady = async () => {
      setCacheChecking(true)
      try {
        const cache = await caches.open('vbiz-public-card-shell-v2')
        const hit = (await cache.match(path)) || (await cache.match(window.location.origin + path))
        if (!cancelled) setOfflineReady(Boolean(hit))
      } catch {
        if (!cancelled) setOfflineReady(false)
      } finally {
        if (!cancelled) setCacheChecking(false)
      }
    }

    void checkOfflineReady()

    return () => {
      cancelled = true
    }
  }, [isOpen, cardSlug])

  const handleClose = () => {
    setInstallMessage(null)
    setNativeAdded(false)
    onClose()
  }

  const handleInstall = async () => {
    setInstallMessage(null)
    if (isInstalled || added) {
      setInstallMessage('This card is already on your Home Screen. Open it from the icon.')
      return
    }
    if (surface === 'ios-inapp') {
      if (!openCardInSafari()) {
        setInstallMessage('Open this card in Safari, then follow the steps below.')
      }
      return
    }

    const result = await promptInstall()
    if (result.ok) {
      setNativeAdded(true)
      setInstallMessage(
        isAndroid
          ? 'Installed. If the icon is only in your app list, follow the steps below to put it on your Home screen.'
          : 'Added. Open the new icon once so offline mode can finish.'
      )
      return
    }
    if (result.reason === 'dismissed') {
      setInstallMessage('Install cancelled. You can try again or use the steps below.')
      return
    }
    setInstallMessage('The install alert did not open. Follow the steps below.')
  }

  return (
    <ProfileModalShell
      isOpen={isOpen}
      onClose={handleClose}
      panelClassName="min-h-0 !max-h-[calc(100svh-max(1rem,env(safe-area-inset-top,0px))-max(1.25rem,env(safe-area-inset-bottom,0px)))] sm:max-w-md"
      backdropClassName="vbiz-modal-backdrop fixed inset-0 z-100 flex items-center justify-center overflow-hidden px-[max(0.75rem,env(safe-area-inset-left,0px))] pt-[max(1rem,env(safe-area-inset-top,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] backdrop-blur-md"
    >
      <div className="relative z-10 max-h-[calc(100svh-max(1rem,env(safe-area-inset-top,0px))-max(1.25rem,env(safe-area-inset-bottom,0px)))] overflow-x-hidden overflow-y-auto overscroll-contain">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(234,179,8,0.24),transparent_34%),linear-gradient(135deg,rgba(15,23,42,0.08),transparent)]" />
        <div className="sticky top-0 z-20 flex justify-end px-3 pt-3">
          <button
            type="button"
            onClick={handleClose}
            className="vbiz-modal-close rounded-full border p-1.5 transition-all focus:outline-none"
            aria-label="Close add to home screen dialog"
          >
            <X size={16} />
          </button>
        </div>

        <div className="relative px-4 pt-1 pb-4">
          <div className="mb-2.5 flex flex-col items-center px-2 text-center">
            <div className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={iconSrc}
                alt=""
                className="h-12 w-12 rounded-2xl border border-white/20 object-cover shadow-lg shadow-black/15"
              />
              <PwaIconBadge />
              <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md">
                <Sparkles size={11} />
              </span>
            </div>
            <p className="vbiz-title mt-2 max-w-full truncate text-sm font-bold">{label}</p>
            <h3 className="vbiz-title mt-1 text-base leading-tight font-bold tracking-tight">
              Add this card to your Home Screen
            </h3>
            <p className="vbiz-description mt-1 text-xs leading-snug">
              {isInstalled || added
                ? 'This card is already on your Home Screen. Open it from the icon.'
                : contactJustSaved
                  ? 'Contact saved. Add this card to your Home Screen to open it in one tap, even offline.'
                  : 'Open it in one tap, keep it offline, and get the latest updates.'}
            </p>
          </div>

          {viewerOwnsCard ? (
            <div
              data-testid="owner-backoffice-note"
              className="mb-2.5 rounded-xl border border-amber-300/40 bg-amber-400/10 px-3 py-2 text-left text-[12px] leading-snug"
            >
              <p className="font-bold">This is your card.</p>
              <p className="mt-0.5">
                This icon is for your customers. To get your own alerts (new contacts, 1-on-1 requests, notes), add the
                vBiz Me back office to your Home Screen instead.
              </p>
              <a href="/settings/notifications" className="mt-1 inline-block font-bold underline">
                Open back-office alert setup
              </a>
            </div>
          ) : null}

          <div className="mb-2.5 grid grid-cols-3 gap-1.5">
            <PwaBenefit icon={Home} label="Home icon" />
            <PwaBenefit icon={WifiOff} label="Offline card" />
            <PwaBenefit icon={Cloud} label="Auto sync" />
          </div>

          <div className="mb-2.5 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5" />
              <p className="text-[11px] font-bold">Offline readiness</p>
            </div>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-black tracking-wide uppercase">
              {cacheChecking ? 'Checking' : offlineReady ? 'Ready' : 'Preparing'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleInstall()}
            disabled={installing}
            className="vbiz-btn mb-2.5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold tracking-wide uppercase transition-all active:scale-[0.98] disabled:opacity-60"
            data-role="primary"
          >
            {installing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Home className="h-4 w-4" />}
            {isInstalled || added
              ? 'Already added'
              : surface === 'ios-inapp'
                ? 'Open in Safari'
                : surface === 'mac-safari'
                  ? 'Add to Dock'
                  : 'Add to Home Screen'}
          </button>

          {isAndroid && added ? <AndroidHomeScreenPlacement label={label} /> : <InstallSteps surface={surface} />}

          {installMessage ? (
            <p className="vbiz-description mt-3 text-center text-[12px] font-medium">{installMessage}</p>
          ) : null}

          <button
            type="button"
            onClick={handleClose}
            className="vbiz-btn mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold tracking-wide uppercase transition-all active:scale-[0.98]"
            data-role="secondary"
          >
            <Check className="h-4 w-4" />
            Complete
          </button>

          {cardSlug && isAndroid ? (
            <div className="mt-2.5 flex flex-col gap-2">
              <a
                href={DEFAULT_ANDROID_APK_URL}
                download="vBiz-Me-Connects-Release.apk"
                onClick={() => {
                  void recordDeferredCardInstallHandoff(cardSlug)
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 py-2.5 text-xs font-bold tracking-wide text-amber-200 uppercase transition-all active:scale-[0.98]"
              >
                <Download className="h-4 w-4" />
                Install Android Mobile App (APK)
              </a>
              <button
                type="button"
                onClick={() => {
                  void openPublicCardInMobileApp(cardSlug).then(() => {
                    setMobileAppConnected(true)
                    setInstallMessage('Opened in vBiz Me Connects. PWA notifications on this phone keep working.')
                  })
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold tracking-wide uppercase transition-all active:scale-[0.98]"
              >
                <Smartphone className="h-4 w-4" />
                {mobileAppConnected ? 'Reopen vBiz Me Connects' : 'Open in vBiz Me Connects App'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </ProfileModalShell>
  )
}

function PwaIconBadge() {
  const count = useSyncExternalStore(subscribePwaBadgeCount, getPwaBadgeCountSnapshot, getServerPwaBadgeCountSnapshot)
  if (count <= 0) return null
  return (
    <span className="absolute -top-1.5 -right-1.5 z-10 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-md shadow-black/20">
      {count > 99 ? '99+' : count}
    </span>
  )
}

function installGuide(surface: PwaInstallSurface): { title: string; steps: string[] } {
  switch (surface) {
    case 'ios-inapp':
      return {
        title: 'Open Safari, then add it',
        steps: [
          'Open this card in Safari.',
          'Tap the Share button at the bottom.',
          'Tap Add to Home Screen, then Add.',
        ],
      }
    case 'ios-safari':
      return {
        title: 'On iPhone Safari',
        steps: ['Tap the Share button at the bottom.', 'Tap Add to Home Screen.', 'Tap Add, then open the new icon.'],
      }
    case 'ios-chrome':
    case 'ios-other':
      return {
        title: 'On this iPhone browser',
        steps: [
          'Tap Share, or the browser menu.',
          'Tap Add to Home Screen, then Add.',
          'Safari gives the most reliable icon.',
        ],
      }
    case 'android':
      return {
        title: 'On Android',
        steps: [
          'Tap Add to Home Screen above, then tap Install.',
          'If the icon only shows in your app list, press and hold it and drag it to your Home screen.',
          'Or open the Chrome menu (⋮), tap Add to home screen, choose Create shortcut, then Add.',
        ],
      }
    case 'mac-safari':
      return {
        title: 'On Mac Safari',
        steps: ['Keep this card tab open.', 'Choose File, then Add to Dock.', 'Open the new Dock icon once.'],
      }
    case 'firefox':
      return {
        title: 'Use Chrome or Edge',
        steps: [
          'Firefox cannot install this card.',
          'Open the card in Chrome or Edge.',
          'Tap Add to Home Screen, then Install.',
        ],
      }
    default:
      return {
        title: 'On this browser',
        steps: [
          'Tap Add to Home Screen above.',
          'Confirm Install in the browser alert.',
          'Or use the browser menu and choose Install app.',
        ],
      }
  }
}

function InstallSteps({ surface }: { surface: PwaInstallSurface }) {
  const guide = installGuide(surface)
  return (
    <div className="vbiz-description rounded-xl border border-white/10 bg-black/20 p-3">
      <p className="mb-2 flex items-center gap-2 text-[12px] font-semibold">
        <Smartphone className="h-4 w-4 shrink-0" />
        {guide.title}
      </p>
      <ol className="space-y-2">
        {guide.steps.map((step, index) => (
          <li key={step} className="flex items-start gap-2 text-[12px] leading-snug">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[10px] font-bold">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * Android launchers decide where a newly installed app goes; many only add it to the
 * app list. A Chrome shortcut or a drag from the app list puts it on the main screen.
 */
function AndroidHomeScreenPlacement({ label }: { label: string }) {
  const steps = [
    `Open your app list (swipe up on the Home screen) and find ${label}.`,
    'Press and hold the icon, then drag it onto your Home screen.',
    'Or in Chrome tap the menu (⋮), Add to home screen, Create shortcut, then Add.',
  ]
  return (
    <div className="vbiz-description rounded-xl border border-white/10 bg-black/20 p-3">
      <p className="mb-2 flex items-center gap-2 text-[12px] font-semibold">
        <Home className="h-4 w-4 shrink-0" />
        Put it on your main Home screen
      </p>
      <ol className="space-y-2">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-2 text-[12px] leading-snug">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[10px] font-bold">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[11px] leading-snug opacity-80">
        Samsung: Home screen settings, turn on Add new apps to Home screen. Pixel: long-press the Home screen, Home
        settings, turn on Add app icons to Home screen.
      </p>
    </div>
  )
}

function PwaBenefit({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/10 px-1 py-1.5 text-center backdrop-blur-sm">
      <Icon className="mx-auto mb-0.5 h-3.5 w-3.5" />
      <p className="text-[9px] leading-tight font-bold tracking-wide uppercase">{label}</p>
    </div>
  )
}
