import { PopOnScreenTip } from '@/components/PopOnScreenTip'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

describe('PopOnScreenTip', () => {
  it('tells Android owners to turn on Pop on screen for the alert category', () => {
    const html = renderToStaticMarkup(<PopOnScreenTip platform="android" />)
    expect(html).toContain('pop-on-screen-tip-android')
    expect(html).toContain('Pop on screen')
    expect(html).toContain('Show as pop-up')
    expect(html).toContain('Alerting')
  })

  it('tells iPhone owners to keep banners on and persistent', () => {
    const html = renderToStaticMarkup(<PopOnScreenTip platform="ios" />)
    expect(html).toContain('pop-on-screen-tip-ios')
    expect(html).toContain('Banners')
    expect(html).toContain('Persistent')
  })
})
