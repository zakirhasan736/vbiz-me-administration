import { describe, expect, it } from 'vitest'

import { isDevToolsScript, isLocalDevelopmentHost, parseSentryDsn, reportSentryEvent } from '@/lib/sentry/report'

describe('parseSentryDsn', () => {
  it('accepts a Sentry DSN and builds the store URL', () => {
    expect(parseSentryDsn('https://public-key@o123.ingest.sentry.io/456')).toEqual({
      key: 'public-key',
      storeUrl: 'https://o123.ingest.sentry.io/api/456/store/',
    })
  })

  it('rejects empty, malformed, and keyless values', () => {
    expect(parseSentryDsn('')).toBeNull()
    expect(parseSentryDsn(undefined)).toBeNull()
    expect(parseSentryDsn('not a url')).toBeNull()
    expect(parseSentryDsn('https://o123.ingest.sentry.io/456')).toBeNull()
    expect(parseSentryDsn('https://public-key@o123.ingest.sentry.io/not-a-project')).toBeNull()
  })
})

describe('reportSentryEvent', () => {
  it('does nothing when no DSN is configured', async () => {
    let called = false
    const sent = await reportSentryEvent({
      dsn: '',
      message: 'ignored',
      fetchImpl: async () => {
        called = true
        return new Response(null, { status: 200 })
      },
    })
    expect(sent).toBe(false)
    expect(called).toBe(false)
  })

  it('posts a browser error when a DSN is set', async () => {
    const captured: { url: string; auth: string; body: { message: string; tags: { app: string } } | null } = {
      url: '',
      auth: '',
      body: null,
    }
    const sent = await reportSentryEvent({
      dsn: 'https://public-key@o123.ingest.sentry.io/456',
      message: "Can't find variable: Notification",
      extra: { project: 'iphone' },
      fetchImpl: async (url, init) => {
        captured.url = String(url)
        captured.auth = String(new Headers(init?.headers).get('X-Sentry-Auth'))
        captured.body = JSON.parse(String(init?.body)) as { message: string; tags: { app: string } }
        return new Response(null, { status: 200 })
      },
    })
    expect(sent).toBe(true)
    expect(captured.url).toBe('https://o123.ingest.sentry.io/api/456/store/')
    expect(captured.auth).toContain('sentry_key=public-key')
    expect(captured.body?.message).toContain('Notification')
    expect(captured.body?.tags.app).toBe('vbiz-me-administration')
  })

  it('swallows a failed delivery', async () => {
    const sent = await reportSentryEvent({
      dsn: 'https://public-key@o123.ingest.sentry.io/456',
      message: 'network down',
      fetchImpl: async () => {
        throw new Error('offline')
      },
    })
    expect(sent).toBe(false)
  })
})

describe('local development is never reported', () => {
  it('recognises localhost and private network hosts', () => {
    for (const host of ['localhost', '127.0.0.1', 'admin.localhost', 'mac.local', '192.168.1.20', '10.0.0.5']) {
      expect(isLocalDevelopmentHost(host)).toBe(true)
    }
    for (const host of ['app.vbizme.com', 'www.vbizme.com', '', undefined]) {
      expect(isLocalDevelopmentHost(host)).toBe(false)
    }
  })

  it('recognises Next.js devtools and localhost scripts', () => {
    expect(
      isDevToolsScript(
        'http://localhost:3000/_next/static/chunks/node_modules_next_dist_compiled_next-devtools_index_0553esy.js'
      )
    ).toBe(true)
    expect(isDevToolsScript('https://app.vbizme.com/_next/static/chunks/next-devtools_index.js')).toBe(true)
    expect(isDevToolsScript('https://app.vbizme.com/_next/static/chunks/app-page.js')).toBe(false)
    expect(isDevToolsScript('')).toBe(false)
  })
})
