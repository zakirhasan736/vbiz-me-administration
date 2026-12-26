'use client'

import { ConfirmModal } from '@/components/ConfirmModal'
import { LiveCountdown, LiveElapsed } from '@/components/LiveCountdown'
import { OneOnOneScheduleModal } from '@/components/admin/OneOnOneScheduleModal'
import { Pagination } from '@/components/ui'
import { toTime24, zonedLocalToUtcMs } from '@/lib/wishSendTime'
import type { OneOnOneRequest, Propose1On1SlotsPayload } from '@/redux/features/oneOnOne/oneOnOne.api'
import {
  useCancelOneOnOneMeetingMutation,
  useCompleteOneOnOneMeetingMutation,
  useDeleteOneOnOneRequestMutation,
  useListOpenOneOnOneRequestsQuery,
  useScheduleOneOnOneMeetingMutation,
} from '@/redux/features/oneOnOne/oneOnOne.api'
import { cn } from '@/utils/cn'
import { ChevronDown, ChevronUp, Clock, Mail, MessageCircle, Phone, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

const PAGE_SIZE = 8

type Props = {
  className?: string
  focusRequestId?: string | null
}

function formatWhen(startAt: string, timezone: string) {
  try {
    const d = new Date(startAt)
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone || undefined,
    })
  } catch {
    return startAt
  }
}

function statusLabel(request: OneOnOneRequest) {
  if (request.meeting) return formatWhen(request.meeting.startAt, request.meeting.timezone)
  if (request.status === 'awaiting_guest') {
    const count = request.slots?.length ?? 0
    return count > 0 ? `Awaiting guest · ${count} option${count === 1 ? '' : 's'} sent` : 'Awaiting guest pick'
  }
  if (request.status === 'open') return 'Awaiting proposed times'
  return request.status
}

/** Earliest proposed slot that is still ahead, as epoch ms. */
function nextSlotMs(request: OneOnOneRequest, now: number): { ms: number; timezone: string } | null {
  let best: { ms: number; timezone: string } | null = null
  for (const slot of request.slots ?? []) {
    const ms = zonedLocalToUtcMs(slot.date, toTime24(slot.startTime), slot.timezone || 'America/New_York')
    if (Number.isFinite(ms) && ms > now && (!best || ms < best.ms)) best = { ms, timezone: slot.timezone }
  }
  return best
}

/** Live timer on each request: meeting countdown, first proposed time, or how long it has waited. */
function OneOnOneTimer({ request }: { request: OneOnOneRequest }) {
  const [mountedAt] = useState(() => Date.now())
  if (request.status === 'scheduled' && request.meeting) {
    return (
      <div className="mt-1.5">
        <LiveCountdown
          at={request.meeting.startAt}
          timezone={request.meeting.timezone}
          label="Meeting in"
          pastLabel="Meeting time has started"
        />
      </div>
    )
  }
  if (request.status === 'awaiting_guest') {
    const next = nextSlotMs(request, mountedAt)
    return next ? (
      <div className="mt-1.5">
        <LiveCountdown at={next.ms} timezone={next.timezone} label="First proposed time in" />
      </div>
    ) : null
  }
  if (request.status === 'open') {
    return (
      <div className="mt-1.5">
        <LiveElapsed since={request.createdAt} label="Waiting for your reply ·" />
      </div>
    )
  }
  return null
}

export function OneOnOneRequestsPanel({ className, focusRequestId = null }: Props) {
  const [page, setPage] = useState(1)
  const [scheduleRequest, setScheduleRequest] = useState<OneOnOneRequest | null>(null)
  const [expandedId, setExpandedId] = useState<string | null | undefined>(undefined)
  const openRequestId = expandedId === undefined ? focusRequestId : expandedId
  const [confirmState, setConfirmState] = useState<{
    open: boolean
    title: string
    description: string
    confirmLabel?: string
    variant?: 'danger' | 'default'
    onConfirm: () => void
  } | null>(null)
  const [, setBusyId] = useState<string | null>(null)

  const [scheduleMeeting] = useScheduleOneOnOneMeetingMutation()
  const [cancelMeeting] = useCancelOneOnOneMeetingMutation()
  const [completeMeeting] = useCompleteOneOnOneMeetingMutation()
  const [deleteRequest] = useDeleteOneOnOneRequestMutation()

  const { data: requestedPage, isLoading: requestedLoading } = useListOpenOneOnOneRequestsQuery(
    { skip: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE },
    { refetchOnMountOrArgChange: true }
  )
  const total = requestedPage?.total ?? 0
  const maxPage = Math.max(1, Math.ceil(total / PAGE_SIZE) || 1)
  const safePage = Math.min(page, maxPage)
  const pageIsPastEnd = total > 0 && page > maxPage
  const { data: lastPage, isLoading: lastPageLoading } = useListOpenOneOnOneRequestsQuery(
    { skip: (safePage - 1) * PAGE_SIZE, limit: PAGE_SIZE },
    { skip: !pageIsPastEnd, refetchOnMountOrArgChange: true }
  )
  const data = pageIsPastEnd ? lastPage : requestedPage
  const isLoading = pageIsPastEnd ? lastPageLoading : requestedLoading
  const items = useMemo(
    () => [...(data?.items ?? [])].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [data?.items]
  )

  const handlePageChange = (nextPage: number) => {
    setExpandedId(null)
    setPage(Math.max(1, Math.min(nextPage, maxPage)))
  }

  const handleSchedule = async (payload: Propose1On1SlotsPayload) => {
    await scheduleMeeting(payload).unwrap()
  }

  const handleCancel = async (requestId: string) => {
    setBusyId(requestId)
    try {
      await cancelMeeting({ requestId }).unwrap()
    } finally {
      setBusyId(null)
    }
  }

  const handleComplete = async (requestId: string) => {
    setBusyId(requestId)
    try {
      await completeMeeting({ requestId }).unwrap()
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (requestId: string) => {
    setBusyId(requestId)
    try {
      await deleteRequest({ requestId }).unwrap()
      if (openRequestId === requestId) setExpandedId(null)
      if (scheduleRequest?.id === requestId) setScheduleRequest(null)
    } finally {
      setBusyId(null)
    }
  }

  const deleteButton = (request: OneOnOneRequest) => (
    <button
      type="button"
      onClick={() =>
        setConfirmState({
          open: true,
          title: 'Delete 1-on-1 request?',
          description: `Permanently delete the request from ${request.guestName}? This cannot be undone.`,
          confirmLabel: 'Delete',
          variant: 'danger',
          onConfirm: () => void handleDelete(request.id),
        })
      }
      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[10px] font-bold tracking-wide text-rose-700 uppercase dark:text-rose-300"
    >
      <Trash2 className="h-3 w-3" />
      Delete
    </button>
  )

  const actions = (request: OneOnOneRequest) => {
    const detailsOpen = openRequestId === request.id
    const canPropose = request.status === 'open' || request.status === 'awaiting_guest'

    if (canPropose) {
      return (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setExpandedId(detailsOpen ? null : request.id)}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold tracking-wide uppercase',
              detailsOpen
                ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-500/10 text-slate-700 dark:text-slate-300'
            )}
          >
            {detailsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {detailsOpen ? 'Hide' : 'Details'}
          </button>
          <button
            type="button"
            onClick={() => setScheduleRequest(request)}
            className="inline-flex items-center gap-1 rounded-lg bg-teal-500/10 px-2.5 py-1.5 text-[10px] font-bold tracking-wide text-teal-700 uppercase dark:text-teal-300"
          >
            <MessageCircle className="h-3 w-3" />
            {request.status === 'awaiting_guest' ? 'Update & reply' : 'Reply & propose'}
          </button>
          {deleteButton(request)}
        </div>
      )
    }

    if (request.status === 'scheduled' && request.meeting) {
      return (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setExpandedId(detailsOpen ? null : request.id)}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold tracking-wide uppercase',
              detailsOpen
                ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-500/10 text-slate-700 dark:text-slate-300'
            )}
          >
            {detailsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {detailsOpen ? 'Hide' : 'Details'}
          </button>
          <button
            type="button"
            onClick={() =>
              setConfirmState({
                open: true,
                title: 'Cancel meeting?',
                description: `Cancel the scheduled meeting with ${request.guestName}?`,
                onConfirm: () => void handleCancel(request.id),
              })
            }
            className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[10px] font-bold tracking-wide text-rose-700 uppercase dark:text-rose-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              setConfirmState({
                open: true,
                title: 'Mark completed?',
                description: `Mark the meeting with ${request.guestName} as completed?`,
                onConfirm: () => void handleComplete(request.id),
              })
            }
            className="rounded-lg bg-slate-500/10 px-2.5 py-1.5 text-[10px] font-bold tracking-wide text-slate-700 uppercase dark:text-slate-300"
          >
            Complete
          </button>
          {deleteButton(request)}
        </div>
      )
    }

    return deleteButton(request)
  }

  return (
    <section
      className={cn(
        'overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-white/10 dark:bg-[#0b1018]',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/5">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-teal-700 uppercase dark:text-teal-300">
            1-on-1
          </p>
          <h3 className="mt-1 text-base font-semibold text-slate-950 dark:text-white">Open requests</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Open Details to read the guest message, then Reply &amp; propose times. They get email and push (if
            enabled).
          </p>
        </div>
        {isLoading ? (
          <div className="h-8 w-8 animate-pulse rounded-full bg-slate-200 dark:bg-white/10" />
        ) : (
          <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-black tracking-wider text-slate-500 uppercase dark:bg-white/10 dark:text-slate-400">
            {total} total
          </span>
        )}
      </div>

      <div className="divide-y divide-slate-100 dark:divide-white/5">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2 px-5 py-4">
              <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100 dark:bg-white/10" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100 dark:bg-white/10" />
            </div>
          ))
        ) : items.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm font-medium text-slate-400">No open 1-on-1 requests.</p>
        ) : (
          items.map((request) => {
            const detailsOpen = openRequestId === request.id
            const guestMessage = request.message?.trim() || ''
            return (
              <article key={request.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      1-on-1 with {request.guestName}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{request.guestEmail}</p>
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      <Clock className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                      {statusLabel(request)}
                    </p>
                    <OneOnOneTimer request={request} />
                    {guestMessage && !detailsOpen ? (
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-slate-500 dark:text-slate-400">Message: </span>
                        {guestMessage}
                      </p>
                    ) : null}
                  </div>
                  {actions(request)}
                </div>

                {detailsOpen ? (
                  <div className="mt-3 space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-white/3">
                    {guestMessage ? (
                      <div className="rounded-xl border border-amber-200/60 bg-amber-50 p-3 dark:border-amber-500/20 dark:bg-amber-500/10">
                        <p className="mb-1 text-[10px] font-bold tracking-wide text-amber-700 uppercase dark:text-amber-300">
                          Guest message
                        </p>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-800 dark:text-slate-100">
                          {guestMessage}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">No message from the guest.</p>
                    )}

                    {request.proposedDescription?.trim() ? (
                      <div className="rounded-xl border border-teal-200/60 bg-teal-50/80 p-3 dark:border-teal-500/20 dark:bg-teal-500/10">
                        <p className="mb-1 text-[10px] font-bold tracking-wide text-teal-700 uppercase dark:text-teal-300">
                          Your last reply
                        </p>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-800 dark:text-slate-100">
                          {request.proposedDescription.trim()}
                        </p>
                      </div>
                    ) : null}

                    <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2 dark:text-slate-300">
                      <p className="inline-flex min-w-0 items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                        <span className="truncate">{request.guestEmail}</span>
                      </p>
                      {request.guestPhone ? (
                        <p className="inline-flex min-w-0 items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                          <span className="truncate">{request.guestPhone}</span>
                        </p>
                      ) : null}
                    </div>

                    {(request.status === 'open' || request.status === 'awaiting_guest') && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setScheduleRequest(request)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-[11px] font-bold tracking-wide text-white uppercase hover:bg-teal-700"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Reply &amp; propose times
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </article>
            )
          })
        )}
      </div>

      {!isLoading && total > PAGE_SIZE ? (
        <div className="border-t border-slate-100 px-5 py-3 dark:border-white/5">
          <Pagination page={safePage} total={total} pageSize={PAGE_SIZE} onPageChange={handlePageChange} />
        </div>
      ) : null}

      {scheduleRequest ? (
        <OneOnOneScheduleModal
          open
          onClose={() => setScheduleRequest(null)}
          request={scheduleRequest}
          onSubmit={async (payload) => {
            await handleSchedule(payload)
          }}
        />
      ) : null}

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        variant={confirmState?.variant || 'default'}
        onConfirm={() => {
          confirmState?.onConfirm()
          setConfirmState(null)
        }}
        onCancel={() => setConfirmState(null)}
      />
    </section>
  )
}
