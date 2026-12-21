import { myInfoPopupStyle } from '@/lib/vcardDisplaySettings'
import { describe, expect, it } from 'vitest'

describe('My Info popup colors', () => {
  const popup = {
    visible: true,
    light: { backgroundColor: '#ffffff', iconColor: '#112233', textColor: '#445566' },
    dark: { backgroundColor: '#000000', iconColor: '#aabbcc' },
  }
  const rows = { visible: true, dark: { backgroundColor: '#222222' } }

  it('maps saved colors to popup CSS variables for the active mode', () => {
    expect(myInfoPopupStyle(popup, rows, 'light')).toMatchObject({
      '--vbiz-modal-bg': '#ffffff',
      '--vbiz-my-info-label': '#112233',
      '--vbiz-my-info-value': '#445566',
    })
    const dark = myInfoPopupStyle(popup, rows, 'dark') as Record<string, string>
    expect(dark['--vbiz-my-info-row']).toBe('#222222')
    expect(dark['--vbiz-my-info-value']).toBeUndefined()
  })

  it('nothing saved keeps the global theme', () => {
    expect(myInfoPopupStyle(undefined, undefined, 'light')).toEqual({})
  })
})
