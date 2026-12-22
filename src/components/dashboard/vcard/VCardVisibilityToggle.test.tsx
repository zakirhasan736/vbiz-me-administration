import { VCardVisibilityToggle } from '@/components/dashboard/vcard/VCardVisibilityToggle'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

describe('VCardVisibilityToggle as the Public / Private listing switch', () => {
  it('shows Private when off and Public when on', () => {
    const off = renderToStaticMarkup(
      <VCardVisibilityToggle
        id="l"
        checked={false}
        label="Listing"
        ariaLabel="Public listing"
        stateLabels={['Private', 'Public']}
        onChange={() => {}}
      />
    )
    expect(off).toContain('Listing')
    expect(off).toContain('Private')
    expect(off).toContain('aria-label="Public listing"')
    const on = renderToStaticMarkup(
      <VCardVisibilityToggle id="l" checked label="Listing" stateLabels={['Private', 'Public']} onChange={() => {}} />
    )
    expect(on).toContain('Public')
  })

  it('keeps the Visibility switch as it was', () => {
    const html = renderToStaticMarkup(<VCardVisibilityToggle id="v" checked onChange={() => {}} />)
    expect(html).toContain('Visibility')
    expect(html).toContain('aria-label="Card visibility"')
  })
})
