import Layout from '@/components/Layout'
import { RequireAuth } from '@/components/require-auth'
import { DashboardTourRoot } from '@/components/tour/DashboardTourRoot'
import { backofficePwaMetadata } from '@/lib/pwa/backofficePwaMetadata'
import type { Metadata } from 'next'

/** Installable on the Home Screen, so iPhone owners can allow alerts. */
export const metadata: Metadata = { ...backofficePwaMetadata }

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <DashboardTourRoot>
        <Layout>{children}</Layout>
      </DashboardTourRoot>
    </RequireAuth>
  )
}
