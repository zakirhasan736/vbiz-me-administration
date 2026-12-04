'use client'

import { AnnouncementMediaOverlay } from '@/components/AnnouncementMediaOverlay'
import { useCardScopeId } from '@/lib/card-scope'
import { CardNoticeModal } from '@/profile-app/components/CardNoticeModal'
import { getOrCreateGuestId } from '@/profile-app/lib/guestId'
import { useProfileIntroContextOptional } from '@/profile-app/providers/ProfileIntroProvider'
import {
  useDismissPublicProfileTeamNoticeMutation,
  useGetPublicProfileTeamNoticeQuery,
} from '@/redux/features/publicAnnouncements/publicAnnouncements.api'
import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

type Props = {
  embedded?: boolean
  profileSlug?: string
  ownerName?: string
  teamNotices?: unknown
}

/**
 * After intro skip / end, show the latest active owner/corporate card notice once per 24 hours.
 */
export function CardNoticeAfterIntro({ embedded, profileSlug, ownerName }: Props) {
  const intro = useProfileIntroContextOptional()
  const profileId = useCardScopeId()
  const slug = profileSlug?.trim() || ''
  const visitorId = useMemo(() => getOrCreateGuestId(), [])
  const [dismissedId, setDismissedId] = useState<string | null>(null)
  const [dismissTeamNotice] = useDismissPublicProfileTeamNoticeMutation()
  const { data: notice } = useGetPublicProfileTeamNoticeQuery(
    { profileId: profileId || '', visitorId, origin: 'owner' },
    {
      skip: !profileId || !slug || embedded || !intro?.introAllowed,
      pollingInterval: 120_000,
      refetchOnMountOrArgChange: 60,
      refetchOnFocus: false,
      refetchOnReconnect: true,
    }
  )
  const noticeId = notice?.id
  const mediaUrl = notice?.mediaUrl?.trim() || ''
  const mediaKind = notice?.mediaKind
  const hasMedia = Boolean(mediaUrl && (mediaKind === 'audio' || mediaKind === 'video' || mediaKind === 'gif'))
  const [mediaOpen, setMediaOpen] = useState(false)
  const [mediaCollapsed, setMediaCollapsed] = useState(false)
  const autoOpenedId = useRef<string | null>(null)

  const eligible =
    !embedded &&
    Boolean(intro) &&
    Boolean(notice) &&
    Boolean(slug) &&
    Boolean(intro?.introAllowed) &&
    !intro?.showPreloader &&
    Boolean(profileId)

  const open = Boolean(eligible && noticeId && dismissedId !== noticeId && !hasMedia)

  useEffect(() => {
    if (!eligible || !hasMedia || !noticeId || dismissedId === noticeId) return
    if (autoOpenedId.current === noticeId) return
    autoOpenedId.current = noticeId
    setMediaCollapsed(false)
    setMediaOpen(true)
  }, [eligible, hasMedia, noticeId, dismissedId])

  const handleClose = async () => {
    if (noticeId) setDismissedId(noticeId)
    if (!notice || !profileId) return
    try {
      await dismissTeamNotice({ profileId, noticeId: notice.id, visitorId }).unwrap()
    } catch {
      setDismissedId(null)
    }
  }

  return (
    <>
      {hasMedia && notice && mediaKind && eligible && dismissedId !== notice.id ? (
        <>
          <AnnouncementMediaOverlay
            open={mediaOpen}
            title={ownerName ? `Notice · ${ownerName}` : 'Notice'}
            body={notice.text}
            url={mediaUrl}
            kind={mediaKind}
            onClose={() => {
              setMediaOpen(false)
              setMediaCollapsed(true)
            }}
          />
          {mediaCollapsed ? (
            <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-3">
              <div className="pointer-events-auto flex w-full max-w-lg items-start gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-3 py-2 text-sky-950 shadow-lg">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black tracking-wider uppercase opacity-70">Announcement</p>
                  <p className="mt-0.5 line-clamp-2 text-sm font-semibold">{notice.text}</p>
                  <button
                    type="button"
                    onClick={() => setMediaOpen(true)}
                    className="mt-2 rounded-lg px-2 py-1 text-xs font-black text-sky-700 hover:bg-sky-100"
                  >
                    Click to view
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleClose()}
                  className="rounded-xl p-1.5 text-sky-700 hover:bg-sky-100"
                  aria-label="Dismiss announcement"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
      <CardNoticeModal open={open} notice={notice ?? null} ownerName={ownerName} onClose={() => void handleClose()} />
    </>
  )
}
