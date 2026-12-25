import AppConnectView from '@/views/AppConnectView'
import type { Metadata } from 'next'
import { Suspense } from 'react'

export const metadata: Metadata = {
  title: 'Connect vBiz Me Connects',
  description: 'Link your vBiz Me account or card to the phone app',
  robots: { index: false, follow: false },
}

export default function AppConnectPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#101011]" aria-hidden />}>
      <AppConnectView />
    </Suspense>
  )
}
