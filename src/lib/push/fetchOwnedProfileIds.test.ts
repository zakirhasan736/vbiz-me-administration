import { fetchOwnedProfileIds } from '@/lib/push/registerOwnerPush'
import { store } from '@/redux/store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const MY_ID = 'admin-1'
const mine = { id: 'my-card', userId: MY_ID, companyUserId: null }
const othersCards = Array.from({ length: 150 }, (_, i) => ({ id: `c${i}`, userId: `u${i}`, companyUserId: null }))
const reply = (rows: unknown[], status = 200) =>
  new Response(JSON.stringify({ success: true, data: { items: rows } }), { status })

describe('fetchOwnedProfileIds', () => {
  beforeEach(() => {
    const state = store.getState()
    vi.spyOn(store, 'getState').mockReturnValue({
      ...state,
      user: { ...state.user, user: { id: MY_ID } },
    } as unknown as ReturnType<typeof store.getState>)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it("finds an admin's own card when the platform has more than 100 newer cards", async () => {
    // Same rules as the API: admins list every card unless scope=owned.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        const query = new URL(input, 'https://app.test').searchParams
        const rows = query.get('scope') === 'owned' ? [mine] : [...othersCards, mine]
        return reply(rows.slice(0, Number(query.get('limit'))))
      })
    )
    expect(await fetchOwnedProfileIds('token')).toEqual(['my-card'])
  })

  it('returns null when the list cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply([], 500))
    )
    expect(await fetchOwnedProfileIds('token')).toBeNull()
  })
})
