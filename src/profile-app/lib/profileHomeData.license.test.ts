import { buildExtraFieldContactItems, formatHomeLicenseLine } from '@/profile-app/lib/profileHomeData'
import { describe, expect, it } from 'vitest'

describe('home license line', () => {
  it('formats the first filled license as label #number and hides an empty one', () => {
    expect(
      formatHomeLicenseLine([
        { id: 'empty', icon: 'License', name: 'License', value: '  ' },
        { id: 'lic', icon: 'License', name: 'License', value: 'NM-10442' },
      ])
    ).toBe('License #NM-10442')
    expect(formatHomeLicenseLine([{ id: 'mail', icon: 'Mail', name: 'Alt email', value: 'a@b.com' }])).toBe('')
    expect(formatHomeLicenseLine(undefined)).toBe('')
  })

  it('shows a license in My Info even when the label is blank, and hides an empty value', () => {
    const items = buildExtraFieldContactItems([
      { id: 'lic', icon: 'License', name: '', value: 'NM-10442' },
      { id: 'blank', icon: 'License', name: 'License', value: '' },
      { id: 'web', icon: 'Website', name: 'Site', value: 'https://example.com' },
    ])
    expect(items.map((item) => item.label)).toEqual(['License', 'Site'])
    expect(items[0]?.value).toBe('NM-10442')
    expect(items[1]?.href).toBe('https://example.com')
  })
})
