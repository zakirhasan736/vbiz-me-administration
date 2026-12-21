import { AlertChannelSwitches } from '@/components/settings/AlertChannelSwitches'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ prefs: { email: true, sms: false, push: true }, updates: [] as unknown[] }))

vi.mock('@/redux/features/alertPrefs/alertPrefs.api', () => ({
  useGetOwnerAlertPrefsQuery: () => ({ data: state.prefs, isLoading: false, isError: false }),
  useUpdateOwnerAlertPrefsMutation: () => [
    (patch: unknown) => {
      state.updates.push(patch)
      return Promise.resolve()
    },
    { isLoading: false },
  ],
}))

const mounted: Array<{ root: Root; host: HTMLElement }> = []
function render() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() => root.render(<AlertChannelSwitches />))
  mounted.push({ root, host })
  return host
}
afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
  state.updates = []
})

describe('AlertChannelSwitches', () => {
  it('shows each channel state and flips one channel at a time', () => {
    const host = render()
    const sw = (name: string) => host.querySelector(`[role="switch"][aria-label="${name}"]`) as HTMLButtonElement
    expect(sw('Push notifications').getAttribute('aria-checked')).toBe('true')
    expect(sw('Text messages').getAttribute('aria-checked')).toBe('false')
    act(() => sw('Email alerts').click())
    act(() => sw('Text messages').click())
    expect(state.updates).toEqual([{ email: false }, { sms: true }])
  })
})
