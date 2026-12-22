import { CreateCrmEventModal } from '@/components/crm/CreateCrmEventModal'
import type { CreateCrmEventSubmitPayload } from '@/lib/buildCreateCrmEventPayload'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/hooks/redux', () => ({ useAppSelector: () => 'user_1' }))
const leadRows = [
  {
    id: 'lead_ada',
    fullName: 'Ada Lovelace',
    email: 'ada@example.com',
    phoneNumber: '+12035550101',
    vCardId: 'card_1',
  },
  { id: 'lead_grace', fullName: 'Grace Hopper', email: 'grace@example.com', phoneNumber: null, vCardId: 'card_1' },
  { id: 'lead_none', fullName: 'No Contact', email: null, phoneNumber: null, vCardId: 'card_1' },
]
vi.mock('@/redux/features/crm/crm.api', () => ({
  useGetCrmLeadsQuery: (args: { profileId?: string } | undefined, opts?: { skip?: boolean }) =>
    opts?.skip || !args?.profileId
      ? { data: undefined, isFetching: false }
      : { data: { items: leadRows, total: leadRows.length, skip: 0, limit: 50, hasMore: false }, isFetching: false },
}))
vi.mock('@/redux/features/profiles/profiles.api', () => ({ useGetProfilesQuery: () => ({ data: { items: [] } }) }))
vi.mock('@/components/admin/ProfileOwnerPicker', () => ({
  default: ({ onChange }: { onChange: (next: unknown) => void }) => (
    <button
      type="button"
      onClick={() =>
        onChange({
          profileId: 'card_1',
          hostName: 'Jordan Lee',
          guestUserDataId: null,
          ownerEmails: ['owner@example.com'],
        })
      }
    >
      Pick card
    </button>
  ),
}))

const mounted: Array<{ root: Root; host: HTMLElement }> = []
const owner = {
  profileId: 'card_1',
  hostName: 'Jordan Lee',
  guestUserDataId: 'lead_1',
  ownerEmails: ['owner@example.com'],
} as never

function render(onSubmit: (p: CreateCrmEventSubmitPayload) => Promise<unknown>, extra: Record<string, unknown> = {}) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() =>
    root.render(
      <CreateCrmEventModal
        open
        onClose={() => {}}
        onSubmit={onSubmit as never}
        lockOwner
        initialOwner={owner}
        allowedScopes={['one_to_one']}
        defaultScope="one_to_one"
        {...extra}
      />
    )
  )
  mounted.push({ root, host })
  // The modal renders through a portal into document.body.
  return document.body
}

function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value)
  act(() => {
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

const button = (host: HTMLElement, label: RegExp) =>
  Array.from(host.querySelectorAll('button')).find((b) => label.test(b.textContent || ''))!

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-12-07T14:00:00.000Z')) // 9:00 AM Eastern
})

afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
  vi.useRealTimers()
})

describe('CreateCrmEventModal send timing', () => {
  it('sends immediately by default with sendNow', async () => {
    const onSubmit = vi.fn(async () => ({ id: 'evt_1' }))
    const host = render(onSubmit)
    expect(host.querySelector('input[type="time"]')).toBeNull()
    setValue(host.querySelector('textarea')!, 'Happy birthday!')
    const send = button(host, /^Send now$/)
    expect(send.disabled).toBe(false)
    await act(async () => send.click())
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ sendNow: true, timezone: 'America/New_York' }))
  })

  it('shows date + time pickers and a per-second countdown for a specific time', async () => {
    const onSubmit = vi.fn(async () => ({ id: 'evt_2' }))
    const host = render(onSubmit)
    act(() => button(host, /Specific date & time/).click())
    setValue(host.querySelector('input[type="date"]')!, '2026-12-07')
    setValue(host.querySelector('input[type="time"]')!, '15:00') // 3:00 PM Eastern = 6h from now
    expect(host.textContent).toContain('Sends in 6h 00m 00s')
    act(() => vi.advanceTimersByTime(5_000))
    expect(host.textContent).toContain('Sends in 5h 59m 55s')

    setValue(host.querySelector('textarea')!, 'See you soon')
    // Must confirm the exact time + timezone first.
    expect(button(host, /^Schedule wish$/).disabled).toBe(true)
    act(() => (host.querySelector('[data-testid="confirm-send-time"]') as HTMLInputElement).click())
    expect(host.textContent).toContain('I confirm this sends at')
    // Changing the time clears the confirmation.
    setValue(host.querySelector('input[type="time"]')!, '15:30')
    expect(button(host, /^Schedule wish$/).disabled).toBe(true)
    // Back to the confirmed time: that exact time was confirmed, so it is allowed again.
    setValue(host.querySelector('input[type="time"]')!, '15:00')
    expect(button(host, /^Schedule wish$/).disabled).toBe(false)
    await act(async () => button(host, /^Schedule wish$/).click())
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ sendNow: false, date: '2026-12-07', time: '3:00 PM' })
    )
  })

  it('blocks a time that has already passed', () => {
    const host = render(async () => ({}))
    act(() => button(host, /Specific date & time/).click())
    setValue(host.querySelector('input[type="date"]')!, '2026-12-07')
    setValue(host.querySelector('input[type="time"]')!, '08:00') // 8:00 AM Eastern, an hour ago
    setValue(host.querySelector('textarea')!, 'Late')
    expect(host.textContent).toContain('That time has already passed')
    expect(button(host, /^Schedule wish$/).disabled).toBe(true)
  })

  it('a single wish needs one picked lead; picking only a card is not enough', async () => {
    const onSubmit = vi.fn(async () => ({}))
    const host = render(onSubmit, { lockOwner: false, initialOwner: null, cardPicker: 'admin' })
    setValue(host.querySelector('textarea')!, 'Happy birthday!')
    expect(host.textContent).toContain('Pick the card first.')
    act(() => button(host, /^Pick card$/).click())
    // Card alone must NOT be sendable (it used to reach every lead of the card).
    expect(button(host, /^Send now$/).disabled).toBe(true)
    expect(host.textContent).toContain('Pick the lead who should get this wish.')
    // Card owners are never listed, only the card's leads.
    const options = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-testid="wish-lead-option"]'))
    expect(options.map((o) => o.textContent)).toEqual([
      expect.stringContaining('Ada Lovelace'),
      expect.stringContaining('Grace Hopper'),
      expect.stringContaining('No Contact'),
    ])
    expect(options[2]!.disabled).toBe(true)
    act(() => options[0]!.click())
    expect(host.querySelector('[data-testid="wish-audience-summary"]')?.textContent).toContain(
      'Sends to Ada Lovelace (email + text).'
    )
    await act(async () => button(host, /^Send now$/).click())
    const payload = (onSubmit.mock.calls[0] as unknown as [CreateCrmEventSubmitPayload])[0]
    expect(payload.scope).toBe('one_to_one')
    expect(payload.recipientLeadIds).toEqual(['lead_ada'])
    expect(payload.guestUserDataId).toBe('lead_ada')
    expect(payload.owner?.profileId).toBe('card_1')
  })

  it('selected leads sends exactly the ticked leads', async () => {
    const onSubmit = vi.fn(async () => ({}))
    const host = render(onSubmit, {
      lockOwner: false,
      initialOwner: null,
      cardPicker: 'admin',
      defaultScope: 'group',
      allowedScopes: ['one_to_one', 'group', 'global'],
    })
    setValue(host.querySelector('textarea')!, 'Thanks!')
    act(() => button(host, /^Pick card$/).click())
    const options = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-testid="wish-lead-option"]'))
    act(() => options[0]!.click())
    act(() => options[1]!.click())
    await act(async () => button(host, /^Send now$/).click())
    const payload = (onSubmit.mock.calls[0] as unknown as [CreateCrmEventSubmitPayload])[0]
    expect(payload.scope).toBe('group')
    expect(payload.recipientLeadIds).toEqual(['lead_ada', 'lead_grace'])
    expect(payload.groupProfileIds).toEqual(['card_1'])
  })

  it('all leads covers one card and must be confirmed with the count', async () => {
    const onSubmit = vi.fn(async () => ({}))
    const host = render(onSubmit, {
      lockOwner: false,
      initialOwner: null,
      cardPicker: 'admin',
      defaultScope: 'global',
      allowedScopes: ['one_to_one', 'group', 'global'],
    })
    setValue(host.querySelector('textarea')!, 'Happy holidays!')
    act(() => button(host, /^Pick card$/).click())
    expect(button(host, /^Send now$/).disabled).toBe(true)
    const confirm = host.querySelector<HTMLInputElement>('[data-testid="wish-confirm-all"] input')!
    expect(host.querySelector('[data-testid="wish-confirm-all"]')?.textContent).toContain(
      'send to all 3 leads of Jordan Lee'
    )
    act(() => confirm.click())
    await act(async () => button(host, /^Send now$/).click())
    const payload = (onSubmit.mock.calls[0] as unknown as [CreateCrmEventSubmitPayload])[0]
    expect(payload.scope).toBe('global')
    expect(payload.recipientLeadIds).toEqual([])
    expect(payload.owner?.profileId).toBe('card_1')
  })

  it('opens on the calendar slot it was launched from', () => {
    const host = render(async () => ({}), { initialDate: '2026-12-09', initialTime: '2:30 PM' })
    expect((host.querySelector('input[type="date"]') as HTMLInputElement).value).toBe('2026-12-09')
    expect((host.querySelector('input[type="time"]') as HTMLInputElement).value).toBe('14:30')
  })
})
