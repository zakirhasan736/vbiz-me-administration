import { CreateCrmEventModal } from '@/components/crm/CreateCrmEventModal'
import type { CreateCrmEventSubmitPayload } from '@/lib/buildCreateCrmEventPayload'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/hooks/redux', () => ({ useAppSelector: () => 'user_1' }))
vi.mock('@/redux/features/crm/crm.api', () => ({ useGetCrmLeadsQuery: () => ({ data: { items: [] } }) }))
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

  it('enables send now for a single wish when a card is selected without a lead id', () => {
    const host = render(async () => ({}), {
      lockOwner: false,
      initialOwner: null,
      allowedScopes: ['one_to_one'],
      defaultScope: 'one_to_one',
    })
    setValue(host.querySelector('textarea')!, 'Happy birthday!')
    expect(button(host, /^Send now$/).disabled).toBe(true)
    expect(host.textContent).toContain('Choose one lead or one card')
    act(() => button(host, /^Pick card$/).click())
    expect(button(host, /^Send now$/).disabled).toBe(false)
  })

  it('opens on the calendar slot it was launched from', () => {
    const host = render(async () => ({}), { initialDate: '2026-12-09', initialTime: '2:30 PM' })
    expect((host.querySelector('input[type="date"]') as HTMLInputElement).value).toBe('2026-12-09')
    expect((host.querySelector('input[type="time"]') as HTMLInputElement).value).toBe('14:30')
  })
})
