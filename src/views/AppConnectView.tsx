'use client'

import { VBIZ_LOGO_PATH } from '@/components/brand/VbizBrandMark'
import { APP_CONNECT_PATH, rememberPostLoginPath } from '@/lib/auth/sessionPolicy'
import {
  createBackofficeAppLink,
  createPublicCardAppLink,
  markMobileAppConnectedOnThisPhone,
  readLastAppCard,
} from '@/lib/push/mobileAppHandOff'
import { useAuth } from '@/providers/AuthProvider'
import { logout as clearAuth } from '@/redux/features/auth/user.slice'
import { store } from '@/redux/store'
import { Loader2 } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'

type LinkState = { status: 'loading' } | { status: 'ready'; link: string } | { status: 'error' } | { status: 'no-card' }

/** One-time links last 5 minutes on the server. */
const LINK_REFRESH_MS = 4 * 60 * 1000

/**
 * Bridge between this browser and the phone app.
 * - default: links the signed-in Back Office account (goes through /login first when signed out)
 * - `?for=card`: follows the public card this browser installed the app from (no login)
 */
export default function AppConnectView() {
  const forCard = useSearchParams().get('for') === 'card'
  const { user, loading } = useAuth()
  const router = useRouter()
  const [state, setState] = useState<LinkState>({ status: 'loading' })
  const autoOpened = useRef(false)
  const userId = user?.uid

  const prepare = useCallback(async (): Promise<LinkState | null> => {
    if (forCard) {
      const slug = readLastAppCard()
      return slug ? { status: 'ready', link: await createPublicCardAppLink(slug) } : { status: 'no-card' }
    }
    const result = await createBackofficeAppLink()
    if (result.status !== 'signed-out') return result
    // Drop the stale local session, otherwise /login would bounce straight back here.
    store.dispatch(clearAuth())
    return null
  }, [forCard])

  useEffect(() => {
    if (!forCard && loading) return
    if (!forCard && !userId) {
      rememberPostLoginPath(APP_CONNECT_PATH)
      router.replace('/login')
      return
    }

    let cancelled = false
    const run = async () => {
      const next = await prepare()
      if (cancelled || !next) return
      setState(next)
      if (next.status === 'ready' && !autoOpened.current) {
        autoOpened.current = true
        markMobileAppConnectedOnThisPhone()
        // Some browsers only open apps after a tap; the button below covers that.
        window.location.href = next.link
      }
    }
    void run()

    // Links are single-use, so prepare a new one when the user comes back or lingers.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run()
    }
    const timer = window.setInterval(() => void run(), LINK_REFRESH_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [forCard, loading, userId, prepare, router])

  const retry = async () => {
    setState({ status: 'loading' })
    const next = await prepare()
    if (next) setState(next)
  }

  const copy = {
    loading: { title: 'Connecting…', body: 'Preparing the link to your phone app.' },
    ready: {
      title: forCard ? 'Your card is ready' : 'You’re logged in',
      body: forCard
        ? 'Open the app to finish following this card.'
        : `Open the app to connect ${user?.email || 'your account'} and your cards.`,
    },
    error: { title: 'Couldn’t connect', body: 'Check your internet connection and try again.' },
    'no-card': {
      title: 'Open your card first',
      body: 'We can’t tell which card you came from in this browser. Open the card’s link again and choose to open it in vBiz Me Connects.',
    },
  }[state.status]

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#101011] px-5 text-[#F7F3EC]">
      <div className="w-full max-w-sm text-center" aria-live="polite">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={VBIZ_LOGO_PATH} alt="vBiz Me" className="mx-auto h-20 w-20 rounded-2xl object-contain" />
        <h1 className="mt-6 text-2xl font-bold">{copy.title}</h1>
        <p className="mt-2 text-sm leading-6 text-[#B9B2A6]">{copy.body}</p>

        {state.status === 'loading' ? (
          <Loader2 className="mx-auto mt-8 h-7 w-7 animate-spin text-[#EDC779]" aria-hidden />
        ) : null}
        {state.status === 'ready' ? (
          <a
            href={state.link}
            onClick={markMobileAppConnectedOnThisPhone}
            className="mt-8 block rounded-xl bg-[#EDC779] px-5 py-3.5 text-sm font-bold text-[#201806]"
          >
            Open vBiz Me Connects
          </a>
        ) : null}
        {state.status === 'error' ? (
          <button
            type="button"
            onClick={() => void retry()}
            className="mt-8 w-full rounded-xl bg-[#EDC779] px-5 py-3.5 text-sm font-bold text-[#201806]"
          >
            Try again
          </button>
        ) : null}
      </div>
    </main>
  )
}
