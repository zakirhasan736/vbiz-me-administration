import { BackofficeAppIdentity } from '@/components/BackofficeAppIdentity'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  photoURL: null as string | null,
  owned: [] as Array<Record<string, unknown>>,
  calls: [] as Array<Record<string, unknown>>,
}))

vi.mock('next/navigation', () => ({ usePathname: () => '/' }))
vi.mock('@/providers/AuthProvider', () => ({
  useAuth: () => ({ user: { uid: 'u1', displayName: 'Michaelangelo', photoURL: state.photoURL } }),
}))
vi.mock('@/redux/features/profiles/profiles.api', () => ({
  useGetProfilesQuery: (args: Record<string, unknown>, opts: { skip?: boolean }) => {
    state.calls.push({ ...args, skip: opts?.skip })
    return args.scope === 'owned' ? { data: { items: state.owned }, isError: false } : { data: undefined }
  },
}))

const mounted: Array<{ root: Root; host: HTMLElement }> = []
async function render() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => root.render(<BackofficeAppIdentity />))
  mounted.push({ root, host })
}
const hrefs = (rel: string) =>
  Array.from(document.head.querySelectorAll(`link[rel="${rel}"]`)).map((l) => l.getAttribute('href'))

beforeEach(() => {
  document.head.innerHTML =
    '<link rel="manifest" href="/backoffice.webmanifest"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">'
  Object.assign(state, { photoURL: null, owned: [], calls: [] })
})
afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
})

describe('BackofficeAppIdentity in the page', () => {
  it("uses the owner's own card (owned list) for every Home Screen icon and the manifest", async () => {
    state.owned = [{ id: 'c1', slug: 'michaelangelo', name: 'Michaelangelo', userId: 'u1', updatedAt: 't1' }]
    await render()
    expect(state.calls[0]).toMatchObject({ scope: 'owned' })
    expect(hrefs('apple-touch-icon')).toEqual([
      '/backoffice-icon/192?card=michaelangelo&v=t1',
      '/backoffice-icon/192?card=michaelangelo&v=t1',
    ])
    expect(hrefs('manifest')).toEqual(['/backoffice.webmanifest?card=michaelangelo'])
  })

  it('back-office profile photo comes first, with the card as fallback', async () => {
    state.photoURL = 'https://cdn.example.com/me.jpg'
    state.owned = [{ id: 'c1', slug: 'michaelangelo', name: 'Michaelangelo', userId: 'u1', updatedAt: 't1' }]
    await render()
    expect(hrefs('apple-touch-icon')[0]).toBe(
      '/backoffice-icon/192?card=michaelangelo&photo=https%3A%2F%2Fcdn.example.com%2Fme.jpg&v=t1'
    )
    expect(hrefs('manifest')[0]).toBe(
      '/backoffice.webmanifest?card=michaelangelo&photo=https%3A%2F%2Fcdn.example.com%2Fme.jpg'
    )
    expect(document.head.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute('content')).toBe(
      'Backoffice - Michaelangelo'
    )
  })

  it('no card of their own: the profile photo is still the icon', async () => {
    state.photoURL = 'https://cdn.example.com/me.jpg'
    await render()
    expect(hrefs('apple-touch-icon')[0]).toBe('/backoffice-icon/192?photo=https%3A%2F%2Fcdn.example.com%2Fme.jpg&v=0')
  })
})
