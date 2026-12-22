'use client'

import { useGetCrmLeadsQuery, type CrmLeadRow } from '@/redux/features/crm/crm.api'
import { cn } from '@/utils/cn'
import { CheckCircle2, Circle, Loader2, Search, Square, SquareCheck } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

export type WishLead = { id: string; fullName: string; email: string | null; phone: string | null }

const PAGE = 50

export function wishLeadFromRow(row: CrmLeadRow): WishLead {
  return {
    id: row.id,
    fullName: row.fullName?.trim() || row.email || row.phoneNumber || 'Lead',
    email: row.email?.trim() || null,
    phone: row.phoneNumber?.trim() || null,
  }
}

/** A lead can get a wish only with an email or a phone number. */
export function wishLeadReachable(lead: Pick<WishLead, 'email' | 'phone'>): boolean {
  return Boolean(lead.email || lead.phone)
}

/** How the wish reaches these leads: "email + text", "email", "text". */
export function wishChannels(leads: WishLead[]): string {
  const email = leads.some((lead) => lead.email)
  const text = leads.some((lead) => lead.phone)
  return email && text ? 'email + text' : email ? 'email' : text ? 'text' : 'no email or phone'
}

type Props = {
  mode: 'one' | 'many'
  /** The card whose CRM leads are listed. Nothing else (card owners, teams) is ever listed. */
  profileId: string | null
  selected: WishLead[]
  onChange: (next: WishLead[]) => void
}

/** Searchable list of ONE card's CRM leads, loaded 50 at a time (no cap). */
export function WishLeadPicker({ mode, profileId, selected, onChange }: Props) {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  const selectedIds = useMemo(() => new Set(selected.map((lead) => lead.id)), [selected])

  const toggle = (row: CrmLeadRow) => {
    const lead = wishLeadFromRow(row)
    if (!wishLeadReachable(lead)) return
    if (mode === 'one') {
      onChange(selectedIds.has(lead.id) ? [] : [lead])
      return
    }
    onChange(selectedIds.has(lead.id) ? selected.filter((item) => item.id !== lead.id) : [...selected, lead])
  }

  if (!profileId) {
    return <p className="text-xs font-medium text-slate-400">Pick a card first to see its leads.</p>
  }

  return (
    <div className="space-y-2" data-testid="wish-lead-picker">
      <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#101826]">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, email or phone"
          aria-label="Search leads"
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-white"
        />
      </label>
      {/* New card or search starts the list over. */}
      <LeadPages
        key={`${profileId}|${debounced}`}
        mode={mode}
        profileId={profileId}
        search={debounced}
        selectedIds={selectedIds}
        selectedCount={selected.length}
        onToggle={toggle}
      />
    </div>
  )
}

function LeadPages(props: {
  mode: 'one' | 'many'
  profileId: string
  search: string
  selectedIds: Set<string>
  selectedCount: number
  onToggle: (row: CrmLeadRow) => void
}) {
  const [pages, setPages] = useState(1)
  const [lastPage, setLastPageState] = useState<{ total: number; hasMore: boolean; fetching: boolean } | null>(null)
  // Keep the same object when nothing changed, so a re-render never loops.
  const setLastPage = useCallback((next: { total: number; hasMore: boolean; fetching: boolean }) => {
    setLastPageState((prev) =>
      prev && prev.total === next.total && prev.hasMore === next.hasMore && prev.fetching === next.fetching
        ? prev
        : next
    )
  }, [])
  return (
    <>
      <div className="max-h-60 overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
        <ul
          className="divide-y divide-slate-100 dark:divide-white/5"
          role={props.mode === 'one' ? 'radiogroup' : 'group'}
        >
          {Array.from({ length: pages }, (_, index) => (
            <LeadPage
              key={index}
              {...props}
              skip={index * PAGE}
              onMeta={index === pages - 1 ? setLastPage : undefined}
            />
          ))}
        </ul>
      </div>
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>
          {lastPage
            ? `${lastPage.total} lead${lastPage.total === 1 ? '' : 's'}${props.search ? ' found' : ' on this card'}`
            : null}
          {props.mode === 'many' && props.selectedCount ? ` · ${props.selectedCount} selected` : null}
        </span>
        {lastPage?.hasMore ? (
          <button
            type="button"
            onClick={() => setPages((count) => count + 1)}
            disabled={lastPage.fetching}
            className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline disabled:opacity-50 dark:text-rose-300"
          >
            {lastPage.fetching ? <Loader2 className="h-3 w-3 animate-spin" /> : null} Show more
          </button>
        ) : null}
      </div>
    </>
  )
}

function LeadPage({
  mode,
  profileId,
  search,
  skip,
  selectedIds,
  onToggle,
  onMeta,
}: {
  mode: 'one' | 'many'
  profileId: string
  search: string
  skip: number
  selectedIds: Set<string>
  onToggle: (row: CrmLeadRow) => void
  onMeta?: (meta: { total: number; hasMore: boolean; fetching: boolean }) => void
}) {
  const { data, isFetching } = useGetCrmLeadsQuery({ profileId, q: search || undefined, skip, limit: PAGE })
  const total = data?.total ?? 0
  const hasMore = Boolean(data?.hasMore)
  const loaded = Boolean(data) || !isFetching
  useEffect(() => {
    if (loaded) onMeta?.({ total, hasMore, fetching: isFetching })
  }, [loaded, hasMore, isFetching, onMeta, total])

  const rows = data?.items ?? []
  if (!rows.length) {
    return skip === 0 ? (
      <li className="px-3 py-3 text-xs text-slate-400">
        {isFetching ? 'Loading leads…' : search ? 'No leads match this search.' : 'This card has no leads yet.'}
      </li>
    ) : null
  }
  return (
    <>
      {rows.map((row) => {
        const lead = wishLeadFromRow(row)
        const reachable = wishLeadReachable(lead)
        const checked = selectedIds.has(lead.id)
        const Icon = mode === 'one' ? (checked ? CheckCircle2 : Circle) : checked ? SquareCheck : Square
        return (
          <li key={row.id}>
            <button
              type="button"
              role={mode === 'one' ? 'radio' : 'checkbox'}
              aria-checked={checked}
              disabled={!reachable}
              onClick={() => onToggle(row)}
              data-testid="wish-lead-option"
              className={cn(
                'flex w-full items-start gap-3 px-3 py-2.5 text-left transition',
                checked ? 'bg-rose-50 dark:bg-rose-500/10' : 'hover:bg-slate-50 dark:hover:bg-white/5',
                !reachable && 'cursor-not-allowed opacity-50'
              )}
            >
              <Icon
                className={cn('mt-0.5 h-4 w-4 shrink-0', checked ? 'text-rose-600' : 'text-slate-300')}
                aria-hidden
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {lead.fullName}
                </span>
                <span className="block truncate text-[11px] text-slate-500">
                  {reachable ? [lead.email, lead.phone].filter(Boolean).join(' · ') : 'No email or phone'}
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </>
  )
}

/** Total leads on a card, for the "All leads" confirmation. */
export function useCardLeadTotal(profileId: string | null) {
  const { data, isFetching } = useGetCrmLeadsQuery(
    { profileId: profileId || undefined, skip: 0, limit: 1 },
    { skip: !profileId }
  )
  return { total: data?.total ?? null, loading: isFetching }
}
