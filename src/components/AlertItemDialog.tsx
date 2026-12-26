'use client'

import { alertItemFromSearch } from '@/lib/alertItemLink'
import { baseUrl } from '@/redux/api/api'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'

type AlertItem = {
  kind: string
  id: string
  title: string
  body: string
  cardName: string | null
}

/** Opens the one item an alert named. A deleted item says so instead of showing an empty list. */
export function AlertItemDialog() {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const target = alertItemFromSearch(params)
  const targetKey = target ? `${target.kind}:${target.id}` : ''
  const [loaded, setLoaded] = useState<{ key: string; item: AlertItem | null; missing: boolean }>({
    key: '',
    item: null,
    missing: false,
  })

  useEffect(() => {
    if (!target) return
    let cancelled = false
    void fetch(`${baseUrl}/alerts/item?kind=${encodeURIComponent(target.kind)}&id=${encodeURIComponent(target.id)}`, {
      credentials: 'include',
    })
      .then(async (response) => {
        if (cancelled) return
        if (response.status === 404) {
          setLoaded({ key: targetKey, item: null, missing: true })
          return
        }
        if (!response.ok) return
        const payload = (await response.json()) as { data?: AlertItem }
        if (payload.data) setLoaded({ key: targetKey, item: payload.data, missing: false })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [target, targetKey])

  const item = loaded.key === targetKey ? loaded.item : null
  const missing = loaded.key === targetKey ? loaded.missing : false

  if (!target || (!item && !missing)) return null

  const close = () => {
    const next = new URLSearchParams(params.toString())
    for (const key of ['lead', 'contact', 'note', 'request', 'event', 'announcement', 'brief']) next.delete(key)
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname)
  }

  return (
    <div
      className="fixed inset-0 z-[220] flex items-end justify-center bg-slate-950/50 p-4 sm:items-center"
      onClick={close}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        {missing ? (
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">This item no longer exists</p>
        ) : (
          <>
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              {item?.cardName || 'vBiz Me'}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{item?.title}</h2>
            <p className="mt-2 text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-300">{item?.body}</p>
          </>
        )}
        <button
          type="button"
          onClick={close}
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-slate-900"
        >
          Close
        </button>
      </div>
    </div>
  )
}
