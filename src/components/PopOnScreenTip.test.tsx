import { PopOnScreenTip } from '@/components/PopOnScreenTip'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllGlobals())

describe('PopOnScreenTip', () => {
  it('tells Android owners to turn on Pop on screen / Floating notifications', () => {
    const html = renderToStaticMarkup(<PopOnScreenTip platform="android" />)
    expect(html).toContain('pop-on-screen-tip-android')
    expect(html).toContain('Pop on screen')
    expect(html).toContain('Show as pop-up')
    expect(html).toContain('Floating notifications')
    expect(html).toContain('Alerting')
  })

  it('tells iPhone owners to keep banners on and persistent', () => {
    const html = renderToStaticMarkup(<PopOnScreenTip platform="ios" />)
    expect(html).toContain('pop-on-screen-tip-ios')
    expect(html).toContain('Banners')
    expect(html).toContain('Persistent')
  })

  it('shows the Xiaomi steps first on Xiaomi, Redmi and POCO phones', () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Linux; Android 14; 23108RN04Y Build/UP1A) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'
    )
    const host = document.createElement('div')
    const root = createRoot(host)
    act(() => root.render(<PopOnScreenTip platform="android" appName="Chrome" />))
    const xiaomi = host.querySelector('[data-testid="pop-on-screen-tip-xiaomi"]')
    expect(xiaomi?.textContent).toContain('Notifications & status bar')
    expect(xiaomi?.textContent).toContain('Floating notifications')
    expect(xiaomi?.textContent).toContain('Chrome')
    act(() => root.unmount())
  })
})
