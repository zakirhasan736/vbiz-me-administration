'use client'

import { ModalPortal } from '@/components/ModalPortal'
import ProfileOwnerPicker, { type ProfileOwnerSelection } from '@/components/admin/ProfileOwnerPicker'
import { CrmAudioRecorder } from '@/components/crm/CrmAudioRecorder'
import { CrmVideoRecorderModal } from '@/components/crm/CrmVideoRecorderModal'
import { WishLeadPicker, useCardLeadTotal, wishChannels, type WishLead } from '@/components/crm/WishLeadPicker'
import type { CreateCrmEventSubmitPayload } from '@/lib/buildCreateCrmEventPayload'
import { MediaUploadError, uploadMediaWithProgress } from '@/lib/media/uploadMediaWithProgress'
import { wishScopeHint, wishScopeLabel } from '@/lib/meetingScope'
import {
  defaultScheduleSlot,
  formatCountdown,
  formatInstant,
  toDisplayTime,
  toTime24,
  todayInZone,
  viewerTimeZone,
  zonedLocalToUtcMs,
} from '@/lib/wishSendTime'
import { useGetProfilesQuery, type ApiProfile } from '@/redux/features/profiles/profiles.api'
import { CRM_EVENT_TYPES, type CrmEvent, type CrmEventAttachment, type CrmEventType } from '@/types/crmEvent'
import { MEETING_SCOPES, type MeetingScope } from '@/types/meeting'
import { cn } from '@/utils/cn'
import {
  CalendarHeart,
  FileAudio,
  FileVideo,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'

export type { CreateCrmEventSubmitPayload }

export type CreateCrmEventModalProps = {
  open: boolean
  onClose: () => void
  onSubmit: (payload: CreateCrmEventSubmitPayload) => Promise<CrmEvent | void>
  isSubmitting?: boolean
  initialOwner?: ProfileOwnerSelection | null
  lockOwner?: boolean
  allowedScopes?: MeetingScope[]
  defaultScope?: MeetingScope
  groupProfileIds?: string[]
  groupCompanyUserId?: string | null
  initialDate?: string
  initialTime?: string
  initialType?: CrmEventType | string
  title?: string
  subtitle?: string
  cardPicker?: 'admin' | 'own'
  personSearch?: boolean
}

function selectionFromApiProfile(row: ApiProfile): ProfileOwnerSelection {
  const hostName = row.name?.trim() || row.slug?.trim() || 'My card'
  const identity = [row.designation?.trim(), row.companyName?.trim(), row.slug ? `/${row.slug}` : null]
    .filter(Boolean)
    .join(' · ')
  const ownerEmails = [
    ...new Set(
      [row.email, row.user?.email]
        .map((email) => email?.trim().toLowerCase())
        .filter((email): email is string => Boolean(email))
    ),
  ]
  return { profileId: row.id, hostName, ownerEmails, identity }
}

function OwnCardsPicker({
  value,
  onChange,
  label,
}: {
  value: ProfileOwnerSelection | null
  onChange: (next: ProfileOwnerSelection | null) => void
  label: string
}) {
  const { data, isLoading } = useGetProfilesQuery({ limit: 100 })
  const cards = useMemo(() => data?.items ?? [], [data?.items])

  useEffect(() => {
    if (value || !cards.length) return
    onChange(selectionFromApiProfile(cards[0]))
  }, [cards, onChange, value])

  if (isLoading) {
    return <p className="text-xs font-medium text-slate-400">Loading your cards…</p>
  }

  if (!cards.length) {
    return (
      <p className="rounded-2xl border border-amber-200/70 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
        Add a card first, then you can create an event from here.
      </p>
    )
  }

  if (cards.length === 1 && value) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 dark:border-white/10 dark:bg-white/5">
        <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">{label}</p>
        <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{value.hostName}</p>
        {value.identity ? <p className="text-xs text-slate-500 dark:text-slate-400">{value.identity}</p> : null}
      </div>
    )
  }

  return (
    <label className="block space-y-1.5">
      <span className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">{label}</span>
      <select
        value={value?.profileId ?? ''}
        onChange={(event) => {
          const row = cards.find((card) => card.id === event.target.value)
          onChange(row ? selectionFromApiProfile(row) : null)
        }}
        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none dark:border-white/10 dark:bg-[#101826] dark:text-white"
      >
        {cards.map((card) => (
          <option key={card.id} value={card.id}>
            {card.name?.trim() || card.slug || 'Untitled card'}
          </option>
        ))}
      </select>
    </label>
  )
}

function guessResourceType(file: { type: string }): 'image' | 'video' | 'audio' | null {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/')) return 'audio'
  return null
}

function AttachmentIcon({ resourceType }: { resourceType?: string | null }) {
  if (resourceType === 'video') return <FileVideo className="h-4 w-4" />
  if (resourceType === 'audio') return <FileAudio className="h-4 w-4" />
  return <ImageIcon className="h-4 w-4" />
}

type CreateCrmEventModalContentProps = Omit<CreateCrmEventModalProps, 'open'>

function CreateCrmEventModalContent({
  onClose,
  onSubmit,
  isSubmitting = false,
  initialOwner = null,
  lockOwner = false,
  allowedScopes = ['global', 'one_to_one', 'group'],
  defaultScope,
  initialDate,
  initialTime = '10:00 AM',
  initialType = 'Birthday Wish',
  title = 'Create Wish & outreach',
  subtitle = 'Choose a wish type, pick CRM leads, then send it now or schedule it for a specific date and time.',
  cardPicker = 'admin',
}: CreateCrmEventModalContentProps) {
  const scopeOptions = useMemo(
    () => (lockOwner ? (['one_to_one'] as MeetingScope[]) : allowedScopes),
    [allowedScopes, lockOwner]
  )
  const initialScope = defaultScope ?? (lockOwner ? 'one_to_one' : (scopeOptions[0] ?? 'one_to_one'))
  const inputId = useId()
  const fileRef = useRef<HTMLInputElement>(null)

  const [scope, setScope] = useState<MeetingScope>(initialScope)
  // The card whose CRM leads get the wish. Every send type stays inside this one card.
  const [owner, setOwner] = useState<ProfileOwnerSelection | null>(initialOwner)
  const [selectedLeads, setSelectedLeads] = useState<WishLead[]>(() =>
    initialOwner?.guestUserDataId
      ? [
          {
            id: initialOwner.guestUserDataId,
            fullName: initialOwner.hostName,
            email: initialOwner.ownerEmails?.[0] ?? null,
            phone: null,
          },
        ]
      : []
  )
  const [confirmAll, setConfirmAll] = useState(false)
  const [eventType, setEventType] = useState<CrmEventType | string>(initialType)
  const [timezone, setTimezone] = useState('America/New_York')
  // Opened from a calendar slot → schedule for that slot; otherwise default to sending now.
  const [sendMode, setSendMode] = useState<'now' | 'schedule'>(initialDate ? 'schedule' : 'now')
  const [eventDate, setEventDate] = useState(() => initialDate || defaultScheduleSlot('America/New_York').date)
  const [eventTime, setEventTime] = useState(() =>
    initialDate ? toTime24(initialTime) || '10:00' : defaultScheduleSlot('America/New_York').time
  )
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [description, setDescription] = useState('')
  const [attachments, setAttachments] = useState<CrmEventAttachment[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [saved, setSaved] = useState(false)
  const [audioRecording, setAudioRecording] = useState(false)
  const [videoRecorderOpen, setVideoRecorderOpen] = useState(false)

  const cardId = owner?.profileId || null
  const { total: cardLeadTotal } = useCardLeadTotal(scope === 'global' ? cardId : null)

  const pickCard = useCallback((next: ProfileOwnerSelection | null) => {
    setOwner(next ? { ...next, guestUserDataId: null } : null)
    setSelectedLeads([])
    setConfirmAll(false)
  }, [])

  const mediaBusy = uploading || audioRecording || videoRecorderOpen

  const handleScopeChange = (option: MeetingScope) => {
    setScope(option)
    setConfirmAll(false)
    if (option === 'global') setSelectedLeads([])
    if (option === 'one_to_one') setSelectedLeads((prev) => prev.slice(0, 1))
  }

  const hasDescription = description.trim().length > 0
  // Live countdown to the scheduled send, ticking every second.
  useEffect(() => {
    if (sendMode !== 'schedule') return
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [sendMode])

  const sendAtMs = useMemo(() => zonedLocalToUtcMs(eventDate, eventTime, timezone), [eventDate, eventTime, timezone])
  const viewerZone = useMemo(() => viewerTimeZone(), [])
  const scheduleValid = Number.isFinite(sendAtMs)
  const scheduleInPast = scheduleValid && sendAtMs <= nowMs
  // The owner must confirm the exact send time + timezone before scheduling. Changing the date,
  // time or timezone clears the confirmation, so the confirmed time is always the one that sends.
  const scheduleKey = `${eventDate}|${eventTime}|${timezone}`
  const [confirmedScheduleKey, setConfirmedScheduleKey] = useState<string | null>(null)
  const timeConfirmed = confirmedScheduleKey === scheduleKey
  const scheduleReady = sendMode === 'now' || (scheduleValid && !scheduleInPast && timeConfirmed)

  const audienceReady =
    Boolean(cardId) &&
    (scope === 'global'
      ? confirmAll && (cardLeadTotal ?? 0) > 0
      : scope === 'one_to_one'
        ? selectedLeads.length === 1
        : selectedLeads.length > 0)
  // Wish text is the only required content. Image, audio, and video stay optional.
  const canSubmit = scheduleReady && hasDescription && audienceReady
  const submitHint = canSubmit
    ? null
    : !cardId
      ? 'Pick the card first.'
      : !audienceReady
        ? scope === 'one_to_one'
          ? 'Pick the lead who should get this wish.'
          : scope === 'group'
            ? 'Pick at least one lead.'
            : cardLeadTotal === 0
              ? 'This card has no leads yet.'
              : 'Confirm that every lead of this card should get it.'
        : !hasDescription
          ? 'Write the wish text. Image, audio, and video are optional.'
          : 'Pick a future date and time.'
  const audienceSummary = !cardId
    ? null
    : scope === 'global'
      ? cardLeadTotal != null
        ? `Sends to all ${cardLeadTotal} lead${cardLeadTotal === 1 ? '' : 's'} of ${owner?.hostName || 'this card'}.`
        : null
      : selectedLeads.length
        ? `Sends to ${
            selectedLeads.length === 1
              ? selectedLeads[0]!.fullName
              : `${selectedLeads.length} leads: ${selectedLeads
                  .slice(0, 3)
                  .map((lead) => lead.fullName)
                  .join(', ')}${selectedLeads.length > 3 ? '…' : ''}`
          } (${wishChannels(selectedLeads)}).`
        : null

  const uploadAttachmentFile = useCallback(
    async (file: File) => {
      const profileId = owner?.profileId ?? null
      const result = await uploadMediaWithProgress({
        file,
        profileId,
        attachmentType: 'crm_event',
        onProgress: setUploadProgress,
      })
      // Use what the server stored: recordings are converted to MP4 (H.264/AAC) so they play with sound.
      const storedType = result.mimeType || file.type || ''
      const attachment: CrmEventAttachment = {
        url: result.url,
        fileName: result.fileName || file.name,
        mimeType: storedType || null,
        publicId: result.publicId || null,
        resourceType: guessResourceType({ type: storedType }),
      }
      setAttachments((prev) => [...prev, attachment])
    },
    [owner?.profileId]
  )

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length || mediaBusy) return
    setUploadError(null)
    setUploading(true)
    setUploadProgress(0)
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/') && !file.type.startsWith('video/') && !file.type.startsWith('audio/')) {
          setUploadError('Only image, video, or audio files are allowed.')
          continue
        }
        await uploadAttachmentFile(file)
      }
    } catch (error) {
      const message =
        error instanceof MediaUploadError ? error.message : error instanceof Error ? error.message : 'Upload failed'
      setUploadError(message)
    } finally {
      setUploading(false)
      setUploadProgress(0)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const handleRecordedFile = async (file: File) => {
    setUploadError(null)
    setUploading(true)
    setUploadProgress(0)
    try {
      await uploadAttachmentFile(file)
    } catch (error) {
      const message =
        error instanceof MediaUploadError ? error.message : error instanceof Error ? error.message : 'Upload failed'
      setUploadError(message)
      throw error instanceof Error ? error : new Error(message)
    } finally {
      setUploading(false)
      setUploadProgress(0)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || isSubmitting || mediaBusy) return

    try {
      // Exactly the leads picked (none for "All leads": the server takes every lead of the card).
      const leadIds = scope === 'global' ? [] : selectedLeads.map((lead) => lead.id)
      const single = scope === 'one_to_one' ? selectedLeads[0] : undefined
      const created = await onSubmit({
        scope,
        owner: owner
          ? {
              ...owner,
              guestUserDataId: single?.id ?? null,
              ...(single && !lockOwner ? { ownerEmails: single.email ? [single.email] : [] } : {}),
            }
          : null,
        groupProfileIds: scope === 'group' && cardId ? [cardId] : undefined,
        companyUserId: null,
        type: eventType,
        // "Send now": the server stamps the current time in this timezone.
        date: sendMode === 'now' ? todayInZone(timezone) : eventDate,
        time: sendMode === 'now' ? toDisplayTime(defaultScheduleSlot(timezone).time) : toDisplayTime(eventTime),
        timezone,
        sendNow: sendMode === 'now',
        description: description.trim(),
        attachments,
        globalHost: scope === 'global' ? owner?.hostName?.trim() || undefined : undefined,
        recipientLeadIds: leadIds,
        guestUserDataId: single?.id ?? null,
      })
      // Success → brief confirmation, then auto-close. Errors keep the popup open.
      if (created !== undefined && created !== null) {
        setSaved(true)
        window.setTimeout(() => {
          setSaved(false)
          onClose()
        }, 500)
      }
    } catch {
      // Parent already shows the error toast; leave the form open so the user can fix and retry.
    }
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-10000 flex items-center justify-center p-4">
        <div
          className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
          onClick={() => {
            if (mediaBusy) return
            onClose()
          }}
          aria-hidden
        />
        <div className="animate-in zoom-in-95 relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0b1018]">
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 bg-[linear-gradient(135deg,rgba(244,63,94,0.08),transparent_50%)] px-6 py-5 dark:border-white/5">
            <div>
              <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-rose-700 uppercase dark:text-rose-300">
                <CalendarHeart className="h-3.5 w-3.5" /> Wish & outreach
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">{title}</h2>
              {subtitle ? (
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{subtitle}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-white/10"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {lockOwner && owner ? (
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 dark:border-white/10 dark:bg-white/5">
                  <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">Lead</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{owner.hostName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{owner.identity}</p>
                </div>
              ) : cardPicker === 'admin' ? (
                <ProfileOwnerPicker value={owner} onChange={pickCard} label="Card" listClassName="max-h-40" required />
              ) : (
                <OwnCardsPicker value={owner} onChange={pickCard} label="Card" />
              )}

              {scopeOptions.length > 1 ? (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">Send to</label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {scopeOptions.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => handleScopeChange(option)}
                        className={cn(
                          'rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition',
                          scope === option
                            ? 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-200'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                        )}
                      >
                        {wishScopeLabel(option)}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {wishScopeHint(scope)}
                  </p>
                </div>
              ) : null}

              {lockOwner ? null : scope === 'global' ? (
                cardId ? (
                  <label
                    className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-amber-50 px-4 py-3 dark:border-amber-500/20 dark:bg-amber-500/10"
                    data-testid="wish-confirm-all"
                  >
                    <input
                      type="checkbox"
                      checked={confirmAll}
                      disabled={!cardLeadTotal}
                      onChange={(e) => setConfirmAll(e.target.checked)}
                      className="mt-1"
                    />
                    <span className="text-xs leading-relaxed font-semibold text-amber-900 dark:text-amber-100">
                      {cardLeadTotal == null
                        ? 'Counting this card’s leads…'
                        : cardLeadTotal === 0
                          ? 'This card has no leads yet.'
                          : `Yes, send to all ${cardLeadTotal} lead${cardLeadTotal === 1 ? '' : 's'} of ${owner?.hostName || 'this card'}.`}
                    </span>
                  </label>
                ) : null
              ) : (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    {scope === 'one_to_one' ? 'Lead' : `Leads (${selectedLeads.length} selected)`}
                  </label>
                  <WishLeadPicker
                    mode={scope === 'one_to_one' ? 'one' : 'many'}
                    profileId={cardId}
                    selected={selectedLeads}
                    onChange={setSelectedLeads}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">Event type</label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none dark:border-white/10 dark:bg-[#101826] dark:text-white"
                  >
                    {CRM_EVENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-3 sm:col-span-2">
                  <span className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">When to send</span>
                  <div role="radiogroup" aria-label="When to send" className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { value: 'now', label: 'Send immediately', hint: 'Goes out as soon as you press Send' },
                        { value: 'schedule', label: 'Specific date & time', hint: 'Pick a day and time to send' },
                      ] as const
                    ).map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={sendMode === option.value}
                        onClick={() => setSendMode(option.value)}
                        className={cn(
                          'rounded-xl border px-3 py-2.5 text-left transition-colors',
                          sendMode === option.value
                            ? 'border-slate-950 bg-slate-950 text-white dark:border-rose-500 dark:bg-rose-500/15'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-[#101826] dark:text-slate-200'
                        )}
                      >
                        <span className="block text-sm font-semibold">{option.label}</span>
                        <span
                          className={cn(
                            'block text-[11px]',
                            sendMode === option.value ? 'text-white/75' : 'text-slate-500 dark:text-slate-400'
                          )}
                        >
                          {option.hint}
                        </span>
                      </button>
                    ))}
                  </div>

                  {sendMode === 'schedule' ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`${inputId}-send-date`}
                          className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase"
                        >
                          Date
                        </label>
                        <input
                          id={`${inputId}-send-date`}
                          type="date"
                          required
                          min={todayInZone(timezone, nowMs)}
                          value={eventDate}
                          onChange={(e) => setEventDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none dark:border-white/10 dark:bg-[#101826] dark:text-white"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`${inputId}-send-time`}
                          className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase"
                        >
                          Time
                        </label>
                        <input
                          id={`${inputId}-send-time`}
                          type="time"
                          required
                          step={60}
                          value={eventTime}
                          onChange={(e) => setEventTime(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none dark:border-white/10 dark:bg-[#101826] dark:text-white"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`${inputId}-send-tz`}
                          className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase"
                        >
                          Timezone (USA)
                        </label>
                        <select
                          id={`${inputId}-send-tz`}
                          value={timezone}
                          onChange={(e) => setTimezone(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none dark:border-white/10 dark:bg-[#101826] dark:text-white"
                        >
                          <option value="America/New_York">Eastern</option>
                          <option value="America/Chicago">Central</option>
                          <option value="America/Denver">Mountain</option>
                          <option value="America/Los_Angeles">Pacific</option>
                          <option value="America/Phoenix">Arizona</option>
                        </select>
                      </div>

                      <div
                        aria-live="polite"
                        className={cn(
                          'rounded-xl border px-3 py-2.5 sm:col-span-3',
                          scheduleValid && !scheduleInPast
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                            : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
                        )}
                      >
                        {!scheduleValid ? (
                          <p className="text-sm font-medium">Pick a date and time to send.</p>
                        ) : scheduleInPast ? (
                          <p className="text-sm font-medium">That time has already passed — pick a later time.</p>
                        ) : (
                          <>
                            <p className="text-sm font-semibold tabular-nums">
                              Sends in {formatCountdown(sendAtMs - nowMs)}
                            </p>
                            <p className="mt-0.5 text-[11px] opacity-80">
                              {formatInstant(sendAtMs, timezone)} {timezone.replace('America/', '').replace('_', ' ')}{' '}
                              time
                              {viewerZone !== timezone ? ` · ${formatInstant(sendAtMs)} your time (${viewerZone})` : ''}
                            </p>
                            <label className="mt-2 flex cursor-pointer items-start gap-2 text-[12px] font-semibold">
                              <input
                                type="checkbox"
                                data-testid="confirm-send-time"
                                checked={timeConfirmed}
                                onChange={(e) => setConfirmedScheduleKey(e.target.checked ? scheduleKey : null)}
                                className="mt-0.5 h-4 w-4 accent-emerald-600"
                              />
                              <span>
                                I confirm this sends at {formatInstant(sendAtMs, timezone)}{' '}
                                {timezone.replace('America/', '').replace('_', ' ')} time
                                {viewerZone !== timezone ? ` (${formatInstant(sendAtMs)} where I am)` : ''}.
                              </span>
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Selected leads get the email and text message right away; you get a CRM confirmation.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">Wish text</label>
                <textarea
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  maxLength={5000}
                  placeholder="Write the wish. This text is what gets sent."
                  className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none dark:border-white/10 dark:bg-[#101826] dark:text-white"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                  Attachments (optional — image, audio, or video)
                </label>
                <input
                  ref={fileRef}
                  id={inputId}
                  type="file"
                  accept="image/*,video/*,audio/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleFiles(e.target.files)}
                />
                <button
                  type="button"
                  disabled={mediaBusy}
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-rose-300 bg-rose-50/60 px-3 py-4 text-xs font-semibold text-rose-800 transition hover:border-rose-400 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
                >
                  {uploading && !audioRecording && !videoRecorderOpen ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Uploading… {uploadProgress}%
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" /> Add media files
                    </>
                  )}
                </button>

                <div className={cn('gap-2', audioRecording ? 'flex flex-col' : 'grid grid-cols-1 sm:grid-cols-2')}>
                  <CrmAudioRecorder
                    disabled={uploading || videoRecorderOpen}
                    busy={uploading}
                    onRecordingChange={setAudioRecording}
                    onRecorded={handleRecordedFile}
                    startLabel="Start recording"
                  />
                  {!audioRecording ? (
                    <button
                      type="button"
                      disabled={mediaBusy}
                      onClick={() => setVideoRecorderOpen(true)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50/60 hover:text-rose-800 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-200"
                    >
                      <Video className="h-4 w-4" />
                      Record video
                    </button>
                  ) : null}
                </div>

                {uploadError ? <p className="text-[11px] font-medium text-rose-600">{uploadError}</p> : null}
                {attachments.length ? (
                  <ul className="space-y-2">
                    {attachments.map((item, index) => (
                      <li
                        key={`${item.url}-${index}`}
                        className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/5"
                      >
                        <span className="text-rose-600 dark:text-rose-300">
                          <AttachmentIcon resourceType={item.resourceType} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {item.fileName}
                          </p>
                          <p className="truncate text-[10px] text-slate-400">{item.resourceType || 'file'}</p>
                        </div>
                        <button
                          type="button"
                          disabled={mediaBusy}
                          onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== index))}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-rose-600 disabled:opacity-50 dark:hover:bg-white/10"
                          aria-label="Remove attachment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Optional — upload files or record audio/video in-browser.
                  </p>
                )}
              </div>
            </div>

            {audienceSummary ? (
              <p
                className="mb-2 rounded-xl bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-900 dark:bg-rose-500/10 dark:text-rose-100"
                data-testid="wish-audience-summary"
              >
                {audienceSummary}
                {attachments.length
                  ? ` Includes ${attachments.length} file${attachments.length === 1 ? '' : 's'}.`
                  : ''}
              </p>
            ) : null}
            {submitHint ? (
              <p className="shrink-0 border-t border-slate-100 px-6 pt-3 text-[11px] font-medium text-slate-500 dark:border-white/5 dark:text-slate-400">
                {submitHint}
              </p>
            ) : null}
            <div className="mt-auto flex shrink-0 gap-3 border-t border-slate-100 bg-white px-6 py-4 dark:border-white/5 dark:bg-[#0b1018]">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-slate-200 py-3 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:border-white/10 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || mediaBusy || !canSubmit}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 py-3 text-xs font-semibold tracking-wide text-white uppercase disabled:opacity-60 dark:bg-rose-500 dark:text-white"
              >
                {saved ? (
                  sendMode === 'now' ? (
                    'Sent ✓'
                  ) : (
                    'Scheduled ✓'
                  )
                ) : isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> {sendMode === 'now' ? 'Sending…' : 'Scheduling…'}
                  </>
                ) : sendMode === 'now' ? (
                  'Send now'
                ) : (
                  'Schedule wish'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      <CrmVideoRecorderModal
        open={videoRecorderOpen}
        onClose={() => setVideoRecorderOpen(false)}
        onRecorded={handleRecordedFile}
        uploading={uploading}
      />
    </ModalPortal>
  )
}

export function CreateCrmEventModal({ open, ...rest }: CreateCrmEventModalProps) {
  if (!open) return null

  const formKey = [
    rest.initialOwner?.profileId ?? '',
    rest.defaultScope ?? '',
    rest.initialDate ?? '',
    rest.initialTime ?? '',
    rest.initialType ?? '',
    rest.cardPicker ?? 'admin',
    rest.personSearch ? 'person' : 'cards',
    ...(rest.groupProfileIds ?? []),
  ].join('|')

  return <CreateCrmEventModalContent key={formKey} {...rest} />
}

export { MEETING_SCOPES }
