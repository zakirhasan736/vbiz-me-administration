import type { MyCardTeamNotice } from '@/interfaces/api/myCard'
import { publicApi as api } from '@/redux/api/publicApi'
import type { Announcement } from '@/types/announcement'

type PublicEnvelope<T> = {
  success: boolean
  data: T
  error?: string
}

type PublicAnnouncementSlots = {
  global: Announcement | null
  specific: Announcement | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function flagOn(value: unknown): boolean {
  return value === '1' || value === 'true' || value === true || value === 1
}

function asPublicAnnouncement(value: unknown, slot: 'all' | 'specific'): Announcement | null {
  const row = asRecord(value)
  if (!row) return null
  const id = typeof row.id === 'string' ? row.id.trim() : ''
  const title = typeof row.title === 'string' ? row.title.trim() : ''
  const body = typeof row.body === 'string' ? row.body.trim() : ''
  if (!id || (!title && !body)) return null
  const meta = asRecord(row.meta) ?? {}
  if (meta.channel === 'inbox') return null
  if (flagOn(meta.onlyBackoffice)) return null
  if (!flagOn(meta.showPublic)) return null
  if (meta.source === 'card_notice') return null
  if (slot === 'all' && row.targetType !== 'all') return null
  if (slot === 'specific' && row.targetType !== 'specific') return null
  return row as unknown as Announcement
}

/** Accept the current `{ data: announcement, specific }` body and a nested `{ data: { global, specific } }` body. */
export function readPublicAnnouncementPayload(response: unknown): PublicAnnouncementSlots {
  const record = asRecord(response) ?? {}
  const data = 'data' in record ? record.data : response
  const nested = asRecord(data)
  const nestedSlots = Boolean(nested && ('global' in nested || 'specific' in nested) && typeof nested.id !== 'string')
  if (nested && nestedSlots) {
    return {
      global: asPublicAnnouncement(nested.global, 'all'),
      specific: asPublicAnnouncement(nested.specific, 'specific'),
    }
  }
  return {
    global: asPublicAnnouncement(data, 'all'),
    specific: asPublicAnnouncement(record.specific, 'specific'),
  }
}

export const publicAnnouncementsApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** Global banner for every card, plus a specific-card banner only on the targeted card. */
    getPublicProfileAnnouncement: build.query<
      { global: Announcement | null; specific: Announcement | null },
      { profileId: string; visitorId?: string }
    >({
      query: ({ profileId, visitorId }) =>
        `/profiles/${encodeURIComponent(profileId.trim())}/announcement${
          visitorId ? `?visitorId=${encodeURIComponent(visitorId)}` : ''
        }`,
      transformResponse: (response: unknown) => readPublicAnnouncementPayload(response),
      providesTags: (_result, _error, { profileId }) => [{ type: 'PublicAnnouncement', id: profileId }],
      keepUnusedDataFor: 60,
    }),
    dismissPublicProfileAnnouncement: build.mutation<
      { id: string; dismissed: boolean },
      { profileId: string; announcementId: string; visitorId?: string }
    >({
      query: ({ profileId, announcementId, visitorId }) => ({
        url: `/profiles/${encodeURIComponent(profileId.trim())}/announcement/dismiss`,
        method: 'POST',
        body: { announcementId, visitorId },
      }),
      transformResponse: (response: PublicEnvelope<{ id: string; dismissed: boolean }>) => response?.data,
      invalidatesTags: (_result, _error, { profileId }) => [{ type: 'PublicAnnouncement', id: profileId }],
    }),
    getPublicProfileTeamNotice: build.query<
      MyCardTeamNotice | null,
      { profileId: string; visitorId?: string; origin?: 'admin' | 'owner' }
    >({
      query: ({ profileId, visitorId, origin }) => {
        const params = new URLSearchParams()
        if (visitorId) params.set('visitorId', visitorId)
        if (origin) params.set('origin', origin)
        const qs = params.toString()
        return `/profiles/${encodeURIComponent(profileId.trim())}/team-notices/active${qs ? `?${qs}` : ''}`
      },
      transformResponse: (response: PublicEnvelope<MyCardTeamNotice | null>) => response?.data ?? null,
      providesTags: (_result, _error, { profileId, origin }) => [
        { type: 'PublicAnnouncement', id: `team-notice:${origin || 'any'}:${profileId}` },
      ],
      keepUnusedDataFor: 60,
    }),
    dismissPublicProfileTeamNotice: build.mutation<
      { id: string; dismissed: boolean; suppressUntil: string },
      { profileId: string; noticeId: string; visitorId?: string }
    >({
      query: ({ profileId, noticeId, visitorId }) => ({
        url: `/profiles/${encodeURIComponent(profileId.trim())}/team-notices/${encodeURIComponent(noticeId)}/dismiss`,
        method: 'POST',
        body: { visitorId },
      }),
      transformResponse: (response: PublicEnvelope<{ id: string; dismissed: boolean; suppressUntil: string }>) =>
        response?.data,
      invalidatesTags: (_result, _error, { profileId }) => [
        { type: 'PublicAnnouncement', id: `team-notice:admin:${profileId}` },
        { type: 'PublicAnnouncement', id: `team-notice:owner:${profileId}` },
        { type: 'PublicAnnouncement', id: `team-notice:any:${profileId}` },
      ],
    }),
  }),
  overrideExisting: true,
})

export const {
  useGetPublicProfileAnnouncementQuery,
  useDismissPublicProfileAnnouncementMutation,
  useGetPublicProfileTeamNoticeQuery,
  useDismissPublicProfileTeamNoticeMutation,
} = publicAnnouncementsApi
