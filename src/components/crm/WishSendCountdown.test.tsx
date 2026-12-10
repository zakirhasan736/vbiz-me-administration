import { WishSendCountdown } from '@/components/crm/WishSendCountdown'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mounted: Array<{ root: Root; host: HTMLElement }> = []

function render(node: React.ReactNode) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() => root.render(node))
  mounted.push({ root, host })
  return host
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date('2026-12-07T14:00:00.000Z')) // 9:00 AM Eastern
})

afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
  vi.useRealTimers()
})

describe('WishSendCountdown on a wish card', () => {
  it('counts down every second and shows the US time', () => {
    const host = render(
      <WishSendCountdown startsAt="2026-12-07T20:00:00.000Z" timezone="America/New_York" status="Scheduled" />
    )
    expect(host.textContent).toContain('Waiting to send · sends in 6h 00m 00s')
    expect(host.textContent).toContain('Mon, Dec 7, 3:00 PM Eastern')
    act(() => vi.advanceTimersByTime(3_000))
    expect(host.textContent).toContain('sends in 5h 59m 57s')
  })

  it('shows "Sending now…" at the send time and asks the list to refresh', () => {
    const onDue = vi.fn()
    const host = render(
      <WishSendCountdown
        startsAt="2026-12-07T14:00:02.000Z"
        status="Scheduled"
        timezone="America/New_York"
        onDue={onDue}
      />
    )
    act(() => vi.advanceTimersByTime(3_000))
    expect(host.textContent).toContain('Sending now…')
    act(() => vi.advanceTimersByTime(8_000))
    expect(onDue).toHaveBeenCalledTimes(1)
  })

  it('shows Sent once the server has sent it', () => {
    const host = render(
      <WishSendCountdown
        startsAt="2026-12-07T13:00:00.000Z"
        sentAt="2026-12-07T13:00:01.000Z"
        timezone="America/New_York"
        status="Scheduled"
      />
    )
    expect(host.textContent).toContain('Sent · Mon, Dec 7, 8:00 AM Eastern')
  })

  it('shows nothing for cancelled or completed wishes', () => {
    const host = render(<WishSendCountdown startsAt="2026-12-07T20:00:00.000Z" status="Cancelled" />)
    expect(host.textContent).toBe('')
  })
})
