'use client'

import { useGetSmsQuotaQuery, type SmsQuotaAlert } from '@/redux/features/profiles/profiles.api'
import { createContext, useContext, useMemo, type ReactNode } from 'react'

const SmsQuotaContext = createContext<Map<string, SmsQuotaAlert> | undefined>(undefined)

function monthLabel(monthKey: string) {
  const [year, month] = monthKey.split('-').map((part) => Number(part))
  if (!year || !month) return monthKey
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function smsQuotaMessage(alert: SmsQuotaAlert) {
  return `This account used ${alert.used} of ${alert.limit} text messages in ${monthLabel(alert.monthKey)}. New texts for this card are paused until next month. Email, push, and inbox notices still go out. This is the monthly plan limit.`
}

export function SmsQuotaAlerts({ profileIds, children }: { profileIds: string[]; children: ReactNode }) {
  const ids = useMemo(() => [...new Set(profileIds.filter(Boolean))].sort().join(','), [profileIds])
  const { data } = useGetSmsQuotaQuery(ids, { skip: !ids })
  const map = useMemo(() => {
    const next = new Map<string, SmsQuotaAlert>()
    for (const row of data ?? []) next.set(row.profileId, row)
    return next
  }, [data])
  return <SmsQuotaContext.Provider value={map}>{children}</SmsQuotaContext.Provider>
}

export function useCardSmsQuota(profileId: string) {
  const map = useContext(SmsQuotaContext)
  const { data } = useGetSmsQuotaQuery(profileId, { skip: map !== undefined || !profileId })
  if (map) return map.get(profileId) ?? null
  return data?.find((row) => row.profileId === profileId) ?? null
}

export function SmsQuotaBanner({ profileId, compact = false }: { profileId?: string | null; compact?: boolean }) {
  const alert = useCardSmsQuota(profileId || '')
  if (!profileId || !alert?.highlighted) return null
  return (
    <div
      className={
        compact
          ? 'border-b border-amber-400 bg-amber-200 px-3 py-2 text-[11px] leading-snug font-bold text-amber-950'
          : 'rounded-3xl border-2 border-amber-500 bg-amber-200 p-5 text-amber-950 shadow-sm'
      }
      role="status"
    >
      <p className={compact ? 'font-black tracking-wide uppercase' : 'text-[15px] font-black'}>
        Text message limit reached
      </p>
      <p className={compact ? 'mt-0.5 font-semibold' : 'mt-1 text-xs font-semibold'}>{smsQuotaMessage(alert)}</p>
    </div>
  )
}
