import { CustomColorPicker } from '@/components/color/CustomColorPicker'
import {
  ColorLockFieldset,
  CorporateColorLockProvider,
  CorporateColorNotice,
} from '@/components/color/corporateColorLock'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

describe('corporate color lock', () => {
  it('locks color pickers and color panels on a corporate team member card', () => {
    const html = renderToStaticMarkup(
      <CorporateColorLockProvider locked>
        <CorporateColorNotice owner={false} />
        <CustomColorPicker label="Primary" value="#0a66c2" />
        <ColorLockFieldset>
          <button type="button">Reset colors</button>
        </ColorLockFieldset>
      </CorporateColorLockProvider>
    )
    expect(html).toContain('corporate-color-notice-member')
    expect(html).toContain('Colors come from your corporate owner card')
    expect(html).toMatch(/aria-label="Primary color"[^>]*disabled=""|disabled=""[^>]*aria-label="Primary color"/)
    expect(html).toContain('<fieldset disabled=""')
  })

  it('leaves single and owner cards editable; the owner sees that colors apply to the team', () => {
    const html = renderToStaticMarkup(
      <CorporateColorLockProvider locked={false}>
        <CorporateColorNotice owner />
        <CustomColorPicker label="Primary" value="#0a66c2" />
        <ColorLockFieldset>
          <button type="button">Reset colors</button>
        </ColorLockFieldset>
      </CorporateColorLockProvider>
    )
    expect(html).toContain('corporate-color-notice-owner')
    expect(html).toContain('apply to all your corporate team cards')
    expect(html).not.toContain('disabled=""')
    expect(html).not.toContain('<fieldset')
  })

  it('shows nothing extra on a single card', () => {
    const html = renderToStaticMarkup(
      <CorporateColorLockProvider locked={false}>
        <CorporateColorNotice owner={false} />
      </CorporateColorLockProvider>
    )
    expect(html).toBe('')
  })
})
