import { backofficePwaMetadata } from '@/lib/pwa/backofficePwaMetadata'
import type { Metadata } from 'next'
import { AuthChrome } from './AuthChrome'

export const metadata: Metadata = {
  // A Home Screen icon added from the sign-in page must open as the app too.
  ...backofficePwaMetadata,
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthChrome>{children}</AuthChrome>
}
