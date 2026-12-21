import { NOTES_POPUP_FIELDS, notesPopupStyle } from '@/lib/vcardDisplaySettings'
import type { DisplayFieldConfig } from '@/types/vcardDisplaySettings'
import { describe, expect, it } from 'vitest'

const fields: Record<string, DisplayFieldConfig> = {
  [NOTES_POPUP_FIELDS.popup]: {
    visible: true,
    light: { backgroundColor: '#fefefe', iconColor: '#111111', textColor: '#222222' },
    dark: { backgroundColor: '#101010' },
  },
  [NOTES_POPUP_FIELDS.labels]: { visible: true, light: { textColor: '#333333' } },
  [NOTES_POPUP_FIELDS.inputs]: {
    visible: true,
    light: { backgroundColor: '#f0f0f0', textColor: '#444444', iconColor: '#555555' },
  },
  [NOTES_POPUP_FIELDS.button]: { visible: true, light: { backgroundColor: '#0f766e', textColor: '#fafafa' } },
}
const field = (key: string) => fields[key]

describe('Notes popup colors', () => {
  it('maps every saved color to the notepad CSS variables for the mode', () => {
    expect(notesPopupStyle(field, 'light')).toEqual({
      '--np-bg': '#fefefe',
      '--np-title': '#111111',
      '--np-desc': '#222222',
      '--np-label': '#333333',
      '--np-input-bg': '#f0f0f0',
      '--np-input-fg': '#444444',
      '--np-input-border': '#555555',
      '--np-btn-bg': '#0f766e',
      '--np-btn-fg': '#fafafa',
    })
    expect(notesPopupStyle(field, 'dark')).toEqual({ '--np-bg': '#101010' })
  })

  it('nothing saved keeps the built-in notepad look', () => {
    expect(notesPopupStyle(() => undefined, 'light')).toEqual({})
  })
})
