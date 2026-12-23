import { NextRequest } from 'next/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const upstream = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/serverApi', () => ({
  fetchPublicCardResponse: upstream,
  getApiBaseUrl: () => 'https://api.test',
}))

import { POST } from '@/app/api/push/[...path]/route'

const post = (path: string, body: unknown) =>
  POST(
    new NextRequest(`https://app.test/api/push/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ path: path.split('/') }) }
  )

describe('/api/push proxy', () => {
  beforeEach(() => {
    upstream.mockReset()
    upstream.mockImplementation(async () => new Response(JSON.stringify({ success: true }), { status: 200 }))
  })

  it('forwards a renewed push address, so the phone keeps getting alerts', async () => {
    const body = { old_endpoint: 'https://push/old', endpoint: 'https://push/new', keys: { p256dh: 'p', auth: 'a' } }
    const res = await post('rotate', body)
    expect(res.status).toBe(200)
    expect(upstream).toHaveBeenCalledWith(
      'https://api.test/push/rotate',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(body) })
    )
  })

  it('forwards every POST path the app calls through pushApiUrl()', async () => {
    const source = readFileSync(join(process.cwd(), 'src/profile-app/lib/pushNotifications.ts'), 'utf8')
    const paths = [...new Set([...source.matchAll(/pushApiUrl\('\/([a-z-]+)'\)/g)].map((match) => match[1]))]
    const postPaths = paths.filter((path) => path !== 'vapid-public-key')
    expect(postPaths).toContain('rotate')
    for (const path of postPaths) expect((await post(path, {})).status, path).toBe(200)
  })

  it('still refuses unknown paths', async () => {
    expect((await post('something-else', {})).status).toBe(404)
    expect(upstream).not.toHaveBeenCalled()
  })
})
