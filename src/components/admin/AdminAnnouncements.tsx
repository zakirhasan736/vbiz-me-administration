'use client'

import { ConfirmModal } from '@/components/ConfirmModal'
import { LiveCountdown } from '@/components/LiveCountdown'
import {
  AnnouncementsLiveStatusSkeleton,
  AnnouncementsPreviewSkeleton,
  EventsCountSkeleton,
  RecentPublishesListSkeleton,
  UpcomingEventsListSkeleton,
  WarningsCountSkeleton,
  WarningsNoticesListSkeleton,
} from '@/components/admin/AdminAnnouncementsSkeleton'
import ProfileOwnerPicker, { type ProfileOwnerSelection } from '@/components/admin/ProfileOwnerPicker'
import { ScheduleMeetingModal } from '@/components/admin/ScheduleMeetingModal'
import { AnnouncementMediaListEditor } from '@/components/media/AnnouncementMediaListEditor'
import { describeAnnouncementAudience } from '@/lib/announcementAudience'
import {
  announcementListStatusLabel,
  isAnnouncementHistory,
  isLiveGlobalPublicBanner,
  isNoticeListItem,
  isUpcomingAnnouncement,
  isWarningListItem,
} from '@/lib/announcementListFilters'
import { announcementMediaMeta, readAnnouncementMediaList, type AnnouncementMediaItem } from '@/lib/announcementMedia'
import { meetLinkLabel } from '@/lib/scheduleMeetingNotifications'
import { submitScheduleMeeting } from '@/lib/submitScheduleMeeting'
import { notify } from '@/lib/toast/toast'
import { viewerTimeZone } from '@/lib/wishSendTime'
import {
  useClearLiveAnnouncementMutation,
  useCreateAnnouncementMutation,
  useDeleteAnnouncementMutation,
  useGetAnnouncementsQuery,
  useUpdateAnnouncementMutation,
} from '@/redux/features/adminAnnouncements/adminAnnouncements.api'
import {
  useCreateMeetingMutation,
  useDeleteMeetingMutation,
  useGetMeetingsQuery,
} from '@/redux/features/meetings/meetings.api'
import type { Announcement, AnnouncementType } from '@/types/announcement'
import { cn } from '@/utils/cn'
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Megaphone,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'

function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultTitle(type: AnnouncementType): string {
  if (type === 'warning') return 'Warning notice'
  if (type === 'success') return 'Success notice'
  return 'Info announcement'
}

function AnnouncementAudienceBadges({ notice }: { notice: Announcement }) {
  const audience = describeAnnouncementAudience(notice)
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className={cn(
          'rounded-md px-1.5 py-0.5 text-[9px] font-black tracking-wider uppercase',
          audience.isCardScoped
            ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
            : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
        )}
      >
        {audience.scopeLabel}
      </span>
      {audience.cardLabel ? (
        <span
          className="max-w-48 truncate rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-slate-600 uppercase dark:bg-white/10 dark:text-slate-300"
          title={audience.cardLabel}
        >
          {audience.cardLabel}
        </span>
      ) : null}
      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-slate-500 uppercase dark:bg-white/10 dark:text-slate-400">
        {audience.visibilityLabel}
      </span>
    </div>
  )
}

type BannerDraft = {
  text: string
  type: AnnouncementType
  /** all = everyone; specific = one card owner; group = several card owners (one notice each). */
  targetType: 'all' | 'specific' | 'group'
  media: AnnouncementMediaItem[]
}

const EMPTY_BANNER_DRAFT: BannerDraft = {
  text: '',
  type: 'info',
  targetType: 'all',
  media: [],
}

export default function AdminAnnouncements() {
  const [tab, setTab] = useState<'banner' | 'warnings' | 'events'>('banner')
  const { data: announcementsPage, isLoading: announcementsLoading } = useGetAnnouncementsQuery({
    limit: 200,
  })
  const [createAnnouncement, { isLoading: isPublishing }] = useCreateAnnouncementMutation()
  const [updateAnnouncement, { isLoading: isUpdating }] = useUpdateAnnouncementMutation()
  const [deleteAnnouncement] = useDeleteAnnouncementMutation()
  const [clearLiveAnnouncement, { isLoading: isClearing }] = useClearLiveAnnouncementMutation()

  const { data: meetingsPage, isLoading: meetingsLoading } = useGetMeetingsQuery({ limit: 100 })
  const [createMeeting, { isLoading: isCreatingMeeting }] = useCreateMeetingMutation()
  const [deleteMeeting] = useDeleteMeetingMutation()
  const meetings = useMemo(() => meetingsPage?.items ?? [], [meetingsPage?.items])

  const history = useMemo(() => announcementsPage?.items ?? [], [announcementsPage?.items])
  const liveAnnouncement = useMemo(() => history.find((row) => isLiveGlobalPublicBanner(row)) ?? null, [history])

  const [bannerDraft, setBannerDraft] = useState<BannerDraft | null>(null)
  const [isSaved, setIsSaved] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [onlyBackoffice, setOnlyBackoffice] = useState(false)
  const [startsAtLocal, setStartsAtLocal] = useState('')
  const [bannerOwner, setBannerOwner] = useState<ProfileOwnerSelection | null>(null)
  const [groupOwners, setGroupOwners] = useState<ProfileOwnerSelection[]>([])
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(null)
  const [busyAnnouncementId, setBusyAnnouncementId] = useState<string | null>(null)

  const announcementText = bannerDraft?.text ?? liveAnnouncement?.body ?? ''
  const announcementType = bannerDraft?.type ?? liveAnnouncement?.type ?? 'info'
  const announcementTargetType = bannerDraft?.targetType ?? liveAnnouncement?.targetType ?? 'all'
  const announcementMedia = bannerDraft?.media ?? readAnnouncementMediaList(liveAnnouncement?.meta)

  const patchBannerDraft = (patch: Partial<BannerDraft>) => {
    setBannerDraft({
      text: bannerDraft?.text ?? liveAnnouncement?.body ?? '',
      type: bannerDraft?.type ?? liveAnnouncement?.type ?? 'info',
      targetType: bannerDraft?.targetType ?? liveAnnouncement?.targetType ?? 'all',
      media: bannerDraft?.media ?? readAnnouncementMediaList(liveAnnouncement?.meta),
      ...patch,
    })
  }

  const resetBannerEditor = () => {
    setBannerDraft(EMPTY_BANNER_DRAFT)
    setBannerOwner(null)
    setGroupOwners([])
    setOnlyBackoffice(false)
    setStartsAtLocal('')
    setEditingAnnouncementId(null)
    setFormError(null)
  }

  const editAnnouncement = (notice: Announcement) => {
    const audience = describeAnnouncementAudience(notice)
    setBannerDraft({
      text: notice.body,
      type: notice.type,
      targetType: notice.targetType,
      media: readAnnouncementMediaList(notice.meta),
    })
    setOnlyBackoffice(notice.meta?.showPublic !== '1')
    setStartsAtLocal(notice.startsAt ? toDateTimeLocalValue(notice.startsAt) : '')
    setBannerOwner(
      notice.targetType === 'specific'
        ? {
            profileId: notice.meta?.profileId || '',
            hostName: audience.cardLabel || notice.title || 'Selected card owner',
            ownerEmails: notice.targetEmails,
            identity: notice.targetEmails.join(', ') || audience.cardLabel || notice.meta?.profileId || '',
          }
        : null
    )
    setEditingAnnouncementId(notice.id)
    setFormError(null)
    setTab('banner')
    window.requestAnimationFrame(() => {
      document.getElementById('announcement-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  const [showScheduleModal, setShowScheduleModal] = useState(false)
  const [confirmState, setConfirmState] = useState<{
    open: boolean
    title: string
    description: string
    onConfirm: () => void
  } | null>(null)

  const recentPublishes = useMemo(
    () =>
      [...history]
        .filter((row) => isAnnouncementHistory(row))
        .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [history]
  )

  const upcomingAnnouncements = useMemo(
    () =>
      history
        .filter((row) => isUpcomingAnnouncement(row))
        .sort((a, b) => +new Date(a.startsAt || 0) - +new Date(b.startsAt || 0)),
    [history]
  )

  const warningItems = useMemo(
    () =>
      history
        .filter((row) => isWarningListItem(row, liveAnnouncement?.id))
        .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [history, liveAnnouncement?.id]
  )

  const noticeItems = useMemo(
    () =>
      history
        .filter((row) => isNoticeListItem(row, liveAnnouncement?.id))
        .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [history, liveAnnouncement?.id]
  )

  const upcomingMeetings = useMemo(
    () => meetings.filter((m) => m.status === 'Scheduled').sort((a, b) => String(a.date).localeCompare(String(b.date))),
    [meetings]
  )

  const handlePushBanner = async () => {
    setFormError(null)
    const body = announcementText.trim()
    if (!body) {
      if (editingAnnouncementId) {
        setFormError('Announcement text cannot be empty while editing.')
        return
      }
      try {
        await clearLiveAnnouncement().unwrap()
        setBannerDraft(EMPTY_BANNER_DRAFT)
        setBannerOwner(null)
        setIsSaved(true)
        setTimeout(() => setIsSaved(false), 2000)
      } catch {
        setFormError('Failed to clear the live banner.')
      }
      return
    }

    if (announcementTargetType === 'group') {
      if (!groupOwners.length) {
        setFormError('Select the card owners who should receive this announcement.')
        return
      }
      const missing = groupOwners.filter((owner) => !owner.ownerEmails.length)
      if (missing.length) {
        setFormError(`${missing.map((owner) => owner.hostName).join(', ')}: no linked owner login email.`)
        return
      }
    }

    if (announcementTargetType === 'specific') {
      if (!bannerOwner) {
        setFormError('Select the card owner who should receive this announcement.')
        return
      }
      if (!bannerOwner.ownerEmails.length) {
        setFormError('This card does not have a linked owner login email.')
        return
      }
    }

    try {
      const existingMeta = editingAnnouncementId
        ? history.find((notice) => notice.id === editingAnnouncementId)?.meta
        : undefined
      const nextMeta = Object.fromEntries(
        Object.entries(existingMeta || {}).filter(
          ([key]) =>
            !['showPublic', 'sendPush', 'profileId', 'onlyBackoffice', 'mediaUrl', 'mediaKind', 'mediaList'].includes(
              key
            )
        )
      )
      if (onlyBackoffice) {
        nextMeta.onlyBackoffice = '1'
        // Matrix §8.F — back-office only: in-app (+ email/SMS as needed). No public or owner browser push.
        nextMeta.sendPush = '0'
      } else {
        nextMeta.showPublic = '1'
        nextMeta.sendPush = '1'
      }
      if (announcementTargetType === 'specific' && bannerOwner?.profileId) {
        nextMeta.profileId = bannerOwner.profileId
      }
      Object.assign(nextMeta, announcementMediaMeta(announcementMedia))
      const base = {
        type: announcementType,
        kind: announcementType === 'warning' ? 'warning' : 'announcement',
        title: defaultTitle(announcementType),
        body,
        startsAt: startsAtLocal ? new Date(startsAtLocal).toISOString() : null,
      } as const
      if (announcementTargetType === 'group' && !editingAnnouncementId) {
        // Selected cards: one card-specific notice per owner, so each card shows it and each owner
        // gets their own push/email exactly like a single-card announcement.
        const failed: string[] = []
        for (const owner of groupOwners) {
          try {
            await createAnnouncement({
              ...base,
              status: 'active',
              targetType: 'specific',
              targetEmails: owner.ownerEmails,
              meta: { ...nextMeta, profileId: owner.profileId },
            }).unwrap()
          } catch {
            failed.push(owner.hostName)
          }
        }
        if (failed.length) {
          setFormError(
            `Sent to ${groupOwners.length - failed.length} of ${groupOwners.length}. Failed: ${failed.join(', ')}.`
          )
          return
        }
        notify.success(`Announcement sent to ${groupOwners.length} card owner${groupOwners.length === 1 ? '' : 's'}.`)
      } else {
        const payload = {
          ...base,
          targetType: announcementTargetType === 'group' ? 'specific' : announcementTargetType,
          targetEmails: announcementTargetType === 'specific' ? bannerOwner?.ownerEmails || [] : [],
          meta: nextMeta,
        } as const
        if (editingAnnouncementId) {
          await updateAnnouncement({ id: editingAnnouncementId, body: payload }).unwrap()
        } else {
          await createAnnouncement({ ...payload, status: 'active' }).unwrap()
        }
      }

      setIsSaved(true)
      setTimeout(() => setIsSaved(false), 2000)
      if (editingAnnouncementId) {
        setEditingAnnouncementId(null)
        setBannerDraft(null)
      }
    } catch {
      setFormError('Failed to publish announcement. Please try again.')
    }
  }

  const handleClearBanner = async () => {
    setFormError(null)
    try {
      await clearLiveAnnouncement().unwrap()
      resetBannerEditor()
    } catch {
      setFormError('Failed to clear the live banner.')
    }
  }

  const handleArchiveNotice = async (id: string) => {
    setBusyAnnouncementId(id)
    try {
      await updateAnnouncement({ id, body: { status: 'archived' } }).unwrap()
      if (id === liveAnnouncement?.id && !editingAnnouncementId) resetBannerEditor()
      notify.success('Announcement paused. It is hidden from public cards.')
    } catch {
      notify.error('Could not pause this announcement.')
    } finally {
      setBusyAnnouncementId(null)
    }
  }

  const handleReactivateNotice = async (id: string) => {
    setBusyAnnouncementId(id)
    try {
      await updateAnnouncement({ id, body: { status: 'active' } }).unwrap()
      notify.success('Announcement is active again.')
    } catch {
      notify.error('Could not reactivate this announcement.')
    } finally {
      setBusyAnnouncementId(null)
    }
  }

  const handleDeleteNotice = (notice: Announcement) => {
    setConfirmState({
      open: true,
      title: 'Delete notice?',
      description: `Permanently remove “${notice.title}”? This cannot be restored.`,
      onConfirm: () => {
        void (async () => {
          try {
            setBusyAnnouncementId(notice.id)
            await deleteAnnouncement(notice.id).unwrap()
            if (editingAnnouncementId === notice.id) resetBannerEditor()
            notify.success('Announcement deleted.')
          } catch {
            notify.error('Could not delete this announcement.')
          } finally {
            setBusyAnnouncementId(null)
            setConfirmState(null)
          }
        })()
      },
    })
  }

  const handleCancelMeeting = (id: string) => {
    const target = meetings.find((m) => m.id === id)
    if (!target) return
    setConfirmState({
      open: true,
      title: 'Cancel event?',
      description: `Cancel event with ${target.host}?`,
      onConfirm: () => {
        void (async () => {
          try {
            await deleteMeeting(id).unwrap()
          } finally {
            setConfirmState(null)
          }
        })()
      },
    })
  }

  const hasLiveBanner = Boolean(liveAnnouncement)

  const announcementActions = (notice: Announcement, compact = false) => {
    const busy = busyAnnouncementId === notice.id
    return (
      <div className={cn('flex shrink-0 flex-wrap items-center gap-1.5', compact && 'mt-2')}>
        <button
          type="button"
          disabled={busy}
          onClick={() => editAnnouncement(notice)}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2.5 py-1.5 text-[9px] font-black tracking-wider text-indigo-600 uppercase hover:bg-indigo-500/15 disabled:opacity-50 dark:text-indigo-300"
        >
          <Pencil className="h-3 w-3" /> Edit
        </button>
        {notice.status === 'active' ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleArchiveNotice(notice.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[9px] font-black tracking-wider text-amber-700 uppercase hover:bg-amber-500/15 disabled:opacity-50 dark:text-amber-300"
          >
            <Pause className="h-3 w-3" /> Pause
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleReactivateNotice(notice.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[9px] font-black tracking-wider text-emerald-700 uppercase hover:bg-emerald-500/15 disabled:opacity-50 dark:text-emerald-300"
          >
            <Play className="h-3 w-3" /> Reactivate
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => handleDeleteNotice(notice)}
          className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[9px] font-black tracking-wider text-rose-600 uppercase hover:bg-rose-500/15 disabled:opacity-50 dark:text-rose-300"
          aria-label={`Delete ${notice.title}`}
          title="Delete announcement"
        >
          <Trash2 className="h-3 w-3" /> Delete
        </button>
      </div>
    )
  }

  return (
    <div className="animate-in fade-in mx-auto max-w-7xl space-y-6 p-4 duration-300 sm:p-6 lg:p-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-6 md:flex-row md:items-end dark:border-white/5">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900 dark:text-white">
            <Megaphone className="h-7 w-7 text-indigo-500" />
            Global Announcements
          </h1>
          <p className="mt-1 text-sm font-semibold text-slate-500">
            Send a global banner, a single vCard / team card notice, or a backoffice-only announcement. Every publish
            appears in the lists below.
          </p>
        </div>
        {announcementsLoading ? (
          <AnnouncementsLiveStatusSkeleton />
        ) : hasLiveBanner ? (
          <span className="inline-flex items-center gap-1.5 self-start rounded-xl bg-emerald-500/10 px-3 py-1.5 text-[11px] font-black tracking-wider text-emerald-600 uppercase dark:text-emerald-300">
            <Bell className="h-3.5 w-3.5" /> Banner live
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 self-start rounded-xl bg-slate-100 px-3 py-1.5 text-[11px] font-black tracking-wider text-slate-500 uppercase dark:bg-white/10">
            No live banner
          </span>
        )}
      </div>

      <div className="flex w-full gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-white/5">
        {(
          [
            { id: 'banner' as const, label: 'Live Banner', icon: Megaphone },
            { id: 'warnings' as const, label: 'Warnings & Notices', icon: AlertTriangle },
            { id: 'events' as const, label: 'Upcoming Events', icon: Calendar },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'inline-flex flex-1 flex-col items-center justify-center gap-1 rounded-xl px-3 py-2.5 text-[11px] font-black tracking-wider uppercase transition-all md:flex-row md:gap-2 md:px-4',
              tab === t.id
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                : 'text-slate-500'
            )}
          >
            <t.icon className="h-4 w-4 shrink-0" />
            <span className="text-center leading-tight md:text-left">{t.label}</span>
          </button>
        ))}
      </div>

      {tab === 'banner' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div
            id="announcement-editor"
            className="scroll-mt-6 space-y-5 rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-7 dark:border-white/10 dark:bg-[#0b0f19]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingAnnouncementId ? 'Edit announcement' : 'Push global banner'}
                </h2>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                  {editingAnnouncementId
                    ? 'Update this publish without changing whether it is active or paused.'
                    : 'Publish to everyone, one card owner, or backoffice only. Warnings, notices, and recent publishes list every send.'}
                </p>
              </div>
              {editingAnnouncementId && (
                <button
                  type="button"
                  onClick={resetBannerEditor}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[9px] font-black tracking-wider text-slate-600 uppercase dark:bg-white/10 dark:text-slate-300"
                >
                  <X className="h-3 w-3" /> Cancel edit
                </button>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-[9px] font-black tracking-wider text-slate-400 uppercase">Banner type</label>
              <div className="flex gap-2">
                {(['info', 'warning', 'success'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => patchBannerDraft({ type })}
                    className={cn(
                      'flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-[10px] font-black tracking-wider uppercase transition-all',
                      announcementType === type
                        ? type === 'info'
                          ? 'border-indigo-600 bg-indigo-500 text-white'
                          : type === 'warning'
                            ? 'border-amber-600 bg-amber-500 text-white'
                            : 'border-emerald-600 bg-emerald-500 text-white'
                        : 'border-slate-200/60 bg-slate-50 text-slate-500 dark:border-white/5 dark:bg-slate-900'
                    )}
                  >
                    {type === 'info' && <Info className="h-3.5 w-3.5" />}
                    {type === 'warning' && <AlertTriangle className="h-3.5 w-3.5" />}
                    {type === 'success' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[9px] font-black tracking-wider text-slate-400 uppercase">Target audience</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['all', 'All users'],
                    ['specific', 'Single card'],
                    ['group', 'Selected cards'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    // An existing notice belongs to one audience; group sends create one notice per card.
                    disabled={value === 'group' && Boolean(editingAnnouncementId)}
                    onClick={() => {
                      patchBannerDraft({ targetType: value })
                      setFormError(null)
                    }}
                    className={cn(
                      'rounded-xl border py-2 text-[10px] font-black tracking-wider uppercase disabled:opacity-40',
                      announcementTargetType === value
                        ? 'border-transparent bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'border-slate-200/60 bg-slate-50 text-slate-500 dark:border-white/5 dark:bg-slate-900'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] font-medium text-slate-500">
                {announcementTargetType === 'all'
                  ? 'Every card and back office gets it.'
                  : announcementTargetType === 'specific'
                    ? 'Only the one card owner you pick gets it, on their card and back office.'
                    : 'Each card owner you add gets it on their own card and back office.'}
              </p>
              {announcementTargetType === 'specific' && (
                <ProfileOwnerPicker
                  value={bannerOwner}
                  onChange={(owner) => {
                    setBannerOwner(owner)
                    setFormError(null)
                  }}
                  label="Select card owner"
                  listClassName="max-h-56"
                  includeDrafts
                />
              )}
              {announcementTargetType === 'group' && (
                <div className="space-y-2" data-testid="announcement-group-owners">
                  {groupOwners.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {groupOwners.map((owner) => (
                        <li
                          key={owner.profileId}
                          className="inline-flex items-center gap-1 rounded-full bg-indigo-50 py-1 pr-1 pl-3 text-[11px] font-bold text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200"
                        >
                          {owner.hostName}
                          <button
                            type="button"
                            onClick={() =>
                              setGroupOwners((prev) => prev.filter((row) => row.profileId !== owner.profileId))
                            }
                            className="rounded-full p-0.5 hover:bg-indigo-100 dark:hover:bg-white/10"
                            aria-label={`Remove ${owner.hostName}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <ProfileOwnerPicker
                    value={null}
                    onChange={(owner) => {
                      if (!owner?.profileId) return
                      setGroupOwners((prev) =>
                        prev.some((row) => row.profileId === owner.profileId) ? prev : [...prev, owner]
                      )
                      setFormError(null)
                    }}
                    label={`Add card owners (${groupOwners.length} selected)`}
                    listClassName="max-h-56"
                    includeDrafts
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-[9px] font-black tracking-wider text-slate-400 uppercase">Announcement text</label>
              <textarea
                value={announcementText}
                onChange={(e) => patchBannerDraft({ text: e.target.value })}
                placeholder="Platform upgrade notice, warning, or promotional banner…"
                className="min-h-30 w-full resize-none rounded-xl border border-slate-200/60 bg-slate-50 p-3 text-xs font-semibold outline-none focus:border-indigo-500 dark:border-white/5 dark:bg-slate-900"
              />
            </div>

            <div className="space-y-2">
              <p className="text-[9px] font-black tracking-wider text-slate-400 uppercase">Video, audio and GIFs</p>
              <AnnouncementMediaListEditor
                items={announcementMedia}
                onChange={(next) => patchBannerDraft({ media: next })}
                profileId={announcementTargetType === 'specific' ? bannerOwner?.profileId : null}
              />
            </div>

            <div className="space-y-2">
              <label className="text-[9px] font-black tracking-wider text-slate-400 uppercase">
                Start at (optional)
              </label>
              <input
                type="datetime-local"
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
                className="w-full rounded-xl border border-slate-200/60 bg-slate-50 px-3 py-2.5 text-xs font-semibold outline-none focus:border-indigo-500 dark:border-white/5 dark:bg-slate-900"
              />
              <p className="text-[10px] leading-relaxed text-slate-400">
                Leave empty to publish now. A future time appears under Upcoming announcements.
              </p>
              {startsAtLocal ? (
                <>
                  <p className="text-[10px] font-semibold text-slate-500">
                    Time is in your timezone ({viewerTimeZone()}).
                  </p>
                  <LiveCountdown at={new Date(startsAtLocal).getTime()} label="Publishes in" />
                </>
              ) : null}
            </div>

            <div className="flex flex-col gap-1">
              <label className="inline-flex items-center gap-2 text-xs">
                <input type="checkbox" checked={onlyBackoffice} onChange={(e) => setOnlyBackoffice(e.target.checked)} />
                <span className="text-[11px] font-semibold">Only backoffice</span>
              </label>
              <p className="pl-6 text-[10px] leading-relaxed text-slate-400">
                {onlyBackoffice
                  ? 'Shows in owner backoffice banner and in-app notifications only.'
                  : 'Also shows on the public card and pushes browsers that Allowed notifications on this card (save contact not required).'}
              </p>
            </div>

            {formError && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{formError}</p>}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isPublishing || isUpdating || isClearing}
                onClick={() => void handlePushBanner()}
                className="flex min-w-40 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-3 text-[10px] font-black tracking-wider text-white uppercase hover:bg-indigo-700 disabled:opacity-60"
              >
                {isSaved ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Published
                  </>
                ) : isPublishing || isUpdating ? (
                  editingAnnouncementId ? (
                    'Saving…'
                  ) : (
                    'Publishing…'
                  )
                ) : editingAnnouncementId ? (
                  'Save changes'
                ) : (
                  'Save & push live'
                )}
              </button>
              <button
                type="button"
                disabled={isClearing || isPublishing || isUpdating}
                onClick={() => void handleClearBanner()}
                className="rounded-xl bg-slate-100 px-4 py-3 text-[10px] font-black tracking-wider text-slate-600 uppercase disabled:opacity-60 dark:bg-white/10 dark:text-slate-300"
              >
                {isClearing ? 'Clearing…' : 'Clear banner'}
              </button>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div
              className={cn(
                'rounded-[28px] border p-5',
                announcementType === 'warning'
                  ? 'border-amber-200 bg-amber-50 dark:border-amber-500/20 dark:bg-amber-500/10'
                  : announcementType === 'success'
                    ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/20 dark:bg-emerald-500/10'
                    : 'border-indigo-200 bg-indigo-50 dark:border-indigo-500/20 dark:bg-indigo-500/10'
              )}
            >
              <p className="mb-2 text-[10px] font-black tracking-wider text-slate-500 uppercase">Preview</p>
              {announcementsLoading ? (
                <AnnouncementsPreviewSkeleton />
              ) : (
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {announcementText.trim() || 'Your banner preview will appear here…'}
                </p>
              )}
            </div>

            <div className="rounded-[28px] border border-slate-200/80 bg-white p-5 dark:border-white/10 dark:bg-[#0b0f19]">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Upcoming announcements</h3>
                  <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
                    Scheduled notices that have a future start time.
                  </p>
                </div>
                <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">
                  {upcomingAnnouncements.length} items
                </span>
              </div>
              <div className="mb-5 max-h-48 space-y-2 overflow-y-auto">
                {announcementsLoading ? (
                  <RecentPublishesListSkeleton />
                ) : upcomingAnnouncements.length === 0 ? (
                  <p className="py-4 text-center text-xs font-semibold text-slate-400">No upcoming announcements</p>
                ) : (
                  upcomingAnnouncements.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-2xl border border-sky-100 bg-sky-50/70 p-3 dark:border-sky-500/20 dark:bg-sky-500/10"
                    >
                      <p className="text-[10px] font-black tracking-wider text-sky-600 uppercase">
                        {n.startsAt ? new Date(n.startsAt).toLocaleString() : 'Scheduled'}
                      </p>
                      <LiveCountdown at={n.startsAt} label="Publishes in" compact className="mt-1" />
                      <p className="mt-1 line-clamp-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {n.body}
                      </p>
                      <AnnouncementAudienceBadges notice={n} />
                    </div>
                  ))
                )}
              </div>
              <div className="mb-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-white/5">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Recent publishes</h3>
                  <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
                    Global, single-card, and backoffice-only sends. Pause hides a live banner; delete removes it.
                  </p>
                </div>
                <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">
                  {recentPublishes.length} items
                </span>
              </div>
              <div className="max-h-96 space-y-2 overflow-y-auto">
                {announcementsLoading ? (
                  <RecentPublishesListSkeleton />
                ) : recentPublishes.length === 0 ? (
                  <p className="py-6 text-center text-xs font-semibold text-slate-400">
                    No announcements yet. Publish a global or single-card notice.
                  </p>
                ) : (
                  recentPublishes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3 dark:border-white/5 dark:bg-white/2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'rounded-md px-1.5 py-0.5 text-[9px] font-black tracking-wider uppercase',
                              n.type === 'warning' && 'bg-amber-500/15 text-amber-600',
                              n.type === 'info' && 'bg-indigo-500/15 text-indigo-600',
                              n.type === 'success' && 'bg-emerald-500/15 text-emerald-600'
                            )}
                          >
                            {n.type}
                          </span>
                          <span
                            className={cn(
                              'rounded-md px-1.5 py-0.5 text-[9px] font-black tracking-wider uppercase',
                              announcementListStatusLabel(n) === 'Live'
                                ? 'bg-emerald-500/10 text-emerald-600'
                                : announcementListStatusLabel(n) === 'Upcoming'
                                  ? 'bg-sky-500/10 text-sky-600'
                                  : 'bg-slate-200/70 text-slate-500 dark:bg-white/10'
                            )}
                          >
                            {announcementListStatusLabel(n)}
                          </span>
                          <AnnouncementAudienceBadges notice={n} />
                        </div>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {n.body}
                      </p>
                      {announcementActions(n, true)}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'warnings' && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-[28px] border border-amber-200/70 bg-white shadow-sm dark:border-amber-500/20 dark:bg-[#0b0f19]">
            <div className="flex items-start justify-between gap-3 border-b border-amber-100 px-6 py-4 dark:border-amber-500/10">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                  Warnings
                </h2>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                  Every warning notice — global, single card, live, paused, or backoffice-only.
                </p>
              </div>
              {announcementsLoading ? (
                <WarningsCountSkeleton />
              ) : (
                <span className="inline-flex shrink-0 items-center self-start rounded-lg bg-amber-500/10 px-2.5 py-1 text-[11px] leading-none font-black tracking-wider whitespace-nowrap text-amber-600 uppercase">
                  {warningItems.length} warnings
                </span>
              )}
            </div>
            {announcementsLoading ? (
              <WarningsNoticesListSkeleton />
            ) : warningItems.length === 0 ? (
              <p className="py-12 text-center text-sm font-semibold text-slate-400">
                No warning notices yet. Publish one from Live Banner.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {warningItems.map((n) => (
                  <div key={n.id} className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-amber-600 uppercase">
                          Warning
                        </span>
                        <span
                          className={cn(
                            'rounded-md px-1.5 py-0.5 text-[9px] font-black tracking-wider uppercase',
                            n.status === 'active'
                              ? 'bg-emerald-500/10 text-emerald-600'
                              : 'bg-slate-100 text-slate-500 dark:bg-white/10'
                          )}
                        >
                          {announcementListStatusLabel(n)}
                        </span>
                        <AnnouncementAudienceBadges notice={n} />
                        <span className="text-[10px] font-semibold text-slate-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                      <p className="mt-1 text-xs font-semibold text-slate-500">{n.body}</p>
                    </div>
                    {announcementActions(n)}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-[28px] border border-indigo-200/70 bg-white shadow-sm dark:border-indigo-500/20 dark:bg-[#0b0f19]">
            <div className="flex items-start justify-between gap-3 border-b border-indigo-100 px-6 py-4 dark:border-indigo-500/10">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <Bell className="h-4 w-4 shrink-0 text-indigo-500" />
                  Notices
                </h2>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                  Every info and success notice — global, single card, live, paused, or backoffice-only.
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center self-start rounded-lg bg-indigo-500/10 px-2.5 py-1 text-[11px] leading-none font-black tracking-wider whitespace-nowrap text-indigo-600 uppercase">
                {noticeItems.length} notices
              </span>
            </div>
            {announcementsLoading ? (
              <WarningsNoticesListSkeleton />
            ) : noticeItems.length === 0 ? (
              <p className="py-12 text-center text-sm font-semibold text-slate-400">
                No notices yet. Publish one from Live Banner or a card Notice action.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {noticeItems.map((n) => (
                  <div key={n.id} className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'rounded-md px-1.5 py-0.5 text-[9px] font-black tracking-wider uppercase',
                            n.type === 'success'
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : 'bg-indigo-500/15 text-indigo-600'
                          )}
                        >
                          {n.type === 'success' ? 'Success' : 'Notice'}
                        </span>
                        <span
                          className={cn(
                            'rounded-md px-1.5 py-0.5 text-[9px] font-black tracking-wider uppercase',
                            n.status === 'active'
                              ? 'bg-emerald-500/10 text-emerald-600'
                              : 'bg-slate-100 text-slate-500 dark:bg-white/10'
                          )}
                        >
                          {announcementListStatusLabel(n)}
                        </span>
                        <AnnouncementAudienceBadges notice={n} />
                        <span className="text-[10px] font-semibold text-slate-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                      <p className="mt-1 text-xs font-semibold text-slate-500">{n.body}</p>
                    </div>
                    {announcementActions(n)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'events' && (
        <div className="space-y-6">
          <div
            className={cn(
              'rounded-[28px] border p-5',
              liveAnnouncement?.type === 'warning'
                ? 'border-amber-200 bg-amber-50 dark:border-amber-500/20 dark:bg-amber-500/10'
                : liveAnnouncement?.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/20 dark:bg-emerald-500/10'
                  : 'border-indigo-200 bg-indigo-50 dark:border-indigo-500/20 dark:bg-indigo-500/10'
            )}
          >
            <p className="mb-2 text-[10px] font-black tracking-wider text-slate-500 uppercase">Live global banner</p>
            {announcementsLoading ? (
              <AnnouncementsPreviewSkeleton />
            ) : liveAnnouncement ? (
              <p className="text-sm font-bold text-slate-900 dark:text-white">{liveAnnouncement.body}</p>
            ) : (
              <p className="text-sm font-semibold text-slate-400">No live global banner. Push one from Live Banner.</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-5 dark:border-white/10 dark:bg-[#0b0f19]">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <Plus className="h-4 w-4 text-teal-600" />
                  Schedule upcoming event
                </h2>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                  Same flow as card list, dashboard, and calendar — Zoho Calendar, meeting link, push, and email.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(true)}
                className="w-full rounded-xl bg-slate-950 py-3 text-[10px] font-black tracking-wider text-white uppercase hover:bg-slate-800 dark:bg-teal-500 dark:text-slate-950"
              >
                Book session
              </button>
            </div>

            <div className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-7 dark:border-white/10 dark:bg-[#0b0f19]">
              <div className="mb-4 flex items-start justify-between gap-3">
                <h2 className="flex min-w-0 items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <Clock className="h-4 w-4 shrink-0 text-indigo-500" />
                  Upcoming events
                </h2>
                {meetingsLoading ? (
                  <EventsCountSkeleton />
                ) : (
                  <span className="inline-flex shrink-0 items-center self-start rounded-lg bg-indigo-500/10 px-2.5 py-1 text-[11px] leading-none font-black tracking-wider whitespace-nowrap text-indigo-600 uppercase">
                    {upcomingMeetings.length} scheduled
                  </span>
                )}
              </div>
              <div className="space-y-3 overflow-y-auto">
                {meetingsLoading ? (
                  <UpcomingEventsListSkeleton />
                ) : upcomingMeetings.length === 0 ? (
                  <p className="py-16 text-center text-sm font-semibold text-slate-400">No upcoming events scheduled</p>
                ) : (
                  upcomingMeetings.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-indigo-500/15 bg-indigo-500/5 p-4 sm:flex-row sm:items-center dark:bg-indigo-500/10"
                    >
                      <div>
                        <p className="text-[10px] font-black tracking-wider text-indigo-600 uppercase dark:text-indigo-400">
                          {m.type}
                        </p>
                        <p className="mt-0.5 text-sm font-black text-slate-900 dark:text-white">{m.host}</p>
                        <p className="mt-1 text-xs font-semibold text-slate-500">
                          {m.date} · {m.time}
                          {m.notes ? ` · ${m.notes}` : ''}
                          {m.meetLink ? (
                            <>
                              {' · '}
                              <a
                                href={m.meetLink}
                                target="_blank"
                                rel="noreferrer"
                                className="text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                {meetLinkLabel(m.meetLink) || 'Meeting'}
                              </a>
                            </>
                          ) : null}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCancelMeeting(m.id)}
                        className="self-start rounded-xl bg-rose-50 px-3 py-2 text-[10px] font-black tracking-wider text-rose-600 uppercase dark:bg-rose-500/10"
                      >
                        Cancel
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ScheduleMeetingModal
        open={showScheduleModal}
        onClose={() => setShowScheduleModal(false)}
        isSubmitting={isCreatingMeeting}
        title="Schedule upcoming event"
        onSubmit={async (payload) => {
          try {
            return await submitScheduleMeeting(createMeeting, payload)
          } catch {
            return undefined
          }
        }}
      />

      {confirmState?.open && (
        <ConfirmModal
          open
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.title.includes('Delete') ? 'Delete' : 'Cancel event'}
          variant="danger"
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  )
}
