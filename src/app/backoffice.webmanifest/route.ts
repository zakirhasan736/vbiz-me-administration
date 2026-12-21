/**
 * Web app manifest for the back office (dashboard, CRM, settings).
 *
 * iPhone/iPad only allow Web Push inside a Home Screen web app, and Safari only opens a Home
 * Screen icon as an app (standalone) when the page links a manifest with display "standalone".
 * Without this, "Add to Home Screen → open from the icon → Allow" opened a plain Safari page,
 * owner alerts could never be turned on, and the Home Screen guide kept showing.
 *
 * Public cards keep their own per-card manifest (/vCard/{slug}/manifest.webmanifest).
 */
export function GET() {
  const manifest = {
    id: '/',
    // Distinct from public card apps (/vCard/{slug}/), which customers install.
    name: 'vBiz Me Back Office',
    short_name: 'vBiz Me',
    description: 'Your vBiz Me back office: alerts for new contacts, return visits, meetings and wishes.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui', 'browser'],
    orientation: 'portrait',
    background_color: '#0b0f19',
    theme_color: '#0b0f19',
    icons: [
      { src: '/icon-vbizme-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-vbizme-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    ],
  }
  return new Response(JSON.stringify(manifest), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json',
      'Cache-Control': 'public, max-age=300, must-revalidate',
    },
  })
}
