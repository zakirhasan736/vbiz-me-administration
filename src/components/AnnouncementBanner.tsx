'use client'

import { AnnouncementMediaOverlay } from '@/components/AnnouncementMediaOverlay'
import { useAppDispatch, useAppSelector } from '@/hooks/redux'
import { useOwnerMode } from '@/hooks/useOwnerMode'
import { readAnnouncementMedia } from '@/lib/announcementMedia'
import {
  ANNOUNCEMENT_DISMISS_EVENT,
  dismissAnnouncementEverywhere,
  isAnnouncementUserDismissed,
  roleToAudience,
  seedActiveAnnouncementNotification,
  type NotificationAudience,
} from '@/lib/notifications'
import {
  clearActiveAnnouncementBannerCache,
  useGetActiveAnnouncementQuery,
} from '@/redux/features/adminAnnouncements/adminAnnouncements.api'
import type { Announcement, AnnouncementType } from '@/types/announcement'
import { cn } from '@/utils/cn'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

function isDismissed(id: string): boolean {
  return isAnnouncementUserDismissed(id)
}

function markDismissed(id: string) {
  const trimmed = id.trim()
  if (!trimmed) return
  dismissAnnouncementEverywhere(trimmed)
}

function subscribeDismissals(onStoreChange: () => void) {
  window.addEventListener('storage', onStoreChange)
  window.addEventListener(ANNOUNCEMENT_DISMISS_EVENT, onStoreChange)
  return () => {
    window.removeEventListener('storage', onStoreChange)
    window.removeEventListener(ANNOUNCEMENT_DISMISS_EVENT, onStoreChange)
  }
}

function useIsAnnouncementDismissed(id: string | undefined): boolean {
  const getSnapshot = useCallback(() => (id ? isDismissed(id) : false), [id])
  return useSyncExternalStore(subscribeDismissals, getSnapshot, () => false)
}

const typeStyles: Record<AnnouncementType, { wrap: string; icon: string; button: string; Icon: typeof Info }> = {
  info: {
    wrap: 'border-sky-200/80 bg-sky-50 text-sky-950 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-50',
    icon: 'text-sky-600 dark:text-sky-300',
    button: 'text-sky-700 hover:bg-sky-100/80 dark:text-sky-200 dark:hover:bg-sky-500/20',
    Icon: Info,
  },
  warning: {
    wrap: 'border-amber-200/80 bg-amber-50 text-amber-950 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-50',
    icon: 'text-amber-600 dark:text-amber-300',
    button: 'text-amber-800 hover:bg-amber-100/80 dark:text-amber-100 dark:hover:bg-amber-500/20',
    Icon: AlertTriangle,
  },
  success: {
    wrap: 'border-emerald-200/80 bg-emerald-50 text-emerald-950 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-50',
    icon: 'text-emerald-600 dark:text-emerald-300',
    button: 'text-emerald-800 hover:bg-emerald-100/80 dark:text-emerald-100 dark:hover:bg-emerald-500/20',
    Icon: CheckCircle2,
  },
}

type AnnouncementBannerProps = {
  enabled?: boolean
}

function BackofficeMediaNotice({ item }: { item: Announcement }) {
  const dismissed = useIsAnnouncementDismissed(item.id)
  const media = readAnnouncementMedia(item.meta)
  const [open, setOpen] = useState(false)
  const styles = typeStyles[item.type] ?? typeStyles.info

  if (dismissed) return null

  return (
    <>
      {media ? (
        <AnnouncementMediaOverlay
          open={open}
          title={item.title}
          body={item.body}
          url={media.url}
          kind={media.kind}
          items={media.items}
          onClose={() => setOpen(false)}
        />
      ) : null}
      <div
        className={cn(
          'relative z-40 mx-4 mt-4 overflow-hidden rounded-2xl border shadow-sm md:mx-8 lg:mx-auto lg:max-w-7xl',
          styles.wrap
        )}
      >
        <div className="flex items-start gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black tracking-wider uppercase opacity-70">{item.title || 'Announcement'}</p>
            <p className="mt-0.5 text-sm leading-snug font-semibold">{item.body}</p>
            {media ? (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className={cn('mt-2 inline-flex items-center rounded-lg px-2 py-1 text-xs font-black', styles.button)}
              >
                Click to view
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => {
              dismissAnnouncementEverywhere(item.id)
            }}
            className={cn('shrink-0 rounded-xl p-1.5 transition-colors', styles.button)}
            aria-label="Dismiss announcement"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  )
}

function isInboxOnlyAnnouncement(meta?: Record<string, string>) {
  return meta?.channel === 'inbox'
}

/** Sole render gate — never paint chrome without a real id + content. */
function isRenderableBanner(value: Announcement | null | undefined): value is Announcement {
  if (!value || typeof value !== 'object') return false
  // Reject payload / envelope shapes that can leak into cache during soft nav.
  if ('banner' in value || ('inbox' in value && !('id' in value))) return false
  if (!value.id?.trim()) return false
  if (!value.title?.trim() && !value.body?.trim()) return false
  if (isInboxOnlyAnnouncement(value.meta)) return false
  return true
}

export default function AnnouncementBanner({ enabled = true }: AnnouncementBannerProps) {
  const dispatch = useAppDispatch()
  const { ownerMode } = useOwnerMode()
  const role = useAppSelector((state) => state.user.user?.role)
  const { data } = useGetActiveAnnouncementQuery(undefined, {
    skip: !enabled,
    pollingInterval: 60_000,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  })

  const bannerCandidate = data?.banner
  const banner = isRenderableBanner(bannerCandidate) ? bannerCandidate : null
  const dismissed = useIsAnnouncementDismissed(banner?.id)
  const media = banner && !dismissed ? readAnnouncementMedia(banner.meta) : null
  const [openBannerId, setOpenBannerId] = useState<string | null>(null)
  const mediaOpen = Boolean(banner && media && openBannerId === banner.id)

  const dismissBanner = useCallback(
    (id: string) => {
      const trimmed = id.trim()
      if (!trimmed) return
      markDismissed(trimmed)
      dispatch(clearActiveAnnouncementBannerCache())
    },
    [dispatch]
  )

  useEffect(() => {
    if (!enabled) return
    const audiences: NotificationAudience[] = []
    if (ownerMode === 'corporate' || ownerMode === 'single') audiences.push(ownerMode)
    const roleAudience = roleToAudience(role, ownerMode)
    if (roleAudience === 'admin' && !audiences.includes('admin')) audiences.push('admin')
    if (!audiences.length) return

    const seen = new Set<string>()
    const toSeed = [...(data?.inbox ?? []), ...(data?.cardBanners ?? []), ...(banner ? [banner] : [])]
    for (const item of toSeed) {
      if (!item?.id || !item.title?.trim() || seen.has(item.id)) continue
      seen.add(item.id)
      // Prefer explicit server topic. 1-on-1 / card schedules may use category `event` with topic `card`.
      const explicitTopic = item.meta?.topic?.trim().toLowerCase()
      const topic =
        explicitTopic === 'crm' || explicitTopic === 'card'
          ? (explicitTopic as 'crm' | 'card')
          : item.meta?.category === 'event' ||
              item.meta?.href === '/crm' ||
              (item.meta?.category === 'note' && item.meta?.href?.startsWith('/crm'))
            ? ('crm' as const)
            : ('card' as const)
      for (const audience of audiences) {
        seedActiveAnnouncementNotification({
          audience,
          announcementId: item.id,
          title: item.title,
          body: item.body,
          profileId: item.meta?.profileId,
          userId: item.meta?.userId,
          topic,
          category: topic === 'crm' ? (item.meta?.category === 'note' ? 'note' : 'event') : 'system',
          href:
            item.meta?.href ||
            (topic === 'crm'
              ? '/crm'
              : item.meta?.kind === 'birthday' && item.meta?.profileId
                ? `/vcards/edit/home/${item.meta.profileId}`
                : undefined),
        })
      }
    }
  }, [enabled, data, banner, ownerMode, role])

  const cardBanners = (data?.cardBanners ?? []).filter(
    (item) => isRenderableBanner(item) && item.id !== banner?.id && !isAnnouncementUserDismissed(item.id)
  )
  const mediaInbox = (data?.inbox ?? []).filter((item) => {
    if (!item?.id || item.id === banner?.id || cardBanners.some((bannerItem) => bannerItem.id === item.id)) return false
    if (isAnnouncementUserDismissed(item.id)) return false
    return Boolean(readAnnouncementMedia(item.meta))
  })

  if (!enabled || ((!banner || dismissed) && mediaInbox.length === 0 && cardBanners.length === 0)) {
    return null
  }

  const announcement = banner && !dismissed ? banner : null
  const styles = typeStyles[announcement?.type ?? 'info'] ?? typeStyles.info
  const Icon = styles.Icon
  const ariaRole = announcement?.type === 'warning' ? 'alert' : 'status'

  return (
    <>
      {announcement && media ? (
        <AnnouncementMediaOverlay
          open={mediaOpen}
          title={announcement.title}
          body={announcement.body}
          url={media.url}
          kind={media.kind}
          items={media.items}
          onClose={() => setOpenBannerId(null)}
        />
      ) : null}
      {announcement ? (
        <div
          role={ariaRole}
          aria-live={announcement.type === 'warning' ? 'assertive' : 'polite'}
          className={cn(
            'relative z-40 mx-4 mt-4 overflow-hidden rounded-2xl border shadow-sm md:mx-8 lg:mx-auto lg:max-w-7xl',
            styles.wrap
          )}
        >
          <div className="flex items-start gap-3 px-4 py-3 sm:items-center sm:px-5">
            <Icon className={cn('mt-0.5 h-5 w-5 shrink-0 sm:mt-0', styles.icon)} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-black tracking-wider uppercase opacity-70">{announcement.title}</p>
              <p className="mt-0.5 text-sm leading-snug font-semibold sm:text-[15px]">{announcement.body}</p>
              {media ? (
                <button
                  type="button"
                  onClick={() => setOpenBannerId(announcement.id)}
                  className={cn('mt-2 inline-flex items-center rounded-lg px-2 py-1 text-xs font-black', styles.button)}
                >
                  Click to view
                </button>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissBanner(announcement.id)}
              className={cn('shrink-0 rounded-xl p-1.5 transition-colors', styles.button)}
              aria-label="Dismiss announcement"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
      {cardBanners.map((item) => (
        <BackofficeMediaNotice key={item.id} item={item} />
      ))}
      {mediaInbox.map((item) => (
        <BackofficeMediaNotice key={item.id} item={item} />
      ))}
    </>
  )
}
