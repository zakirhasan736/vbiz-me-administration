import type { Metadata } from 'next'

/**
 * Makes the back office installable as a Home Screen app. Required on iPhone/iPad, where Web
 * Push (owner alerts) only works when the app is opened from its Home Screen icon.
 */
export const backofficePwaMetadata: Pick<Metadata, 'manifest' | 'appleWebApp'> = {
  manifest: '/backoffice.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'vBiz Me',
    statusBarStyle: 'default',
  },
}
