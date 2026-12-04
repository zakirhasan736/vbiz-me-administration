import { describe, expect, it } from 'vitest'
import { readPublicAnnouncementPayload } from './publicAnnouncements.api'

const globalBanner = {
  id: 'global-1',
  title: 'Everyone',
  body: 'All cards',
  targetType: 'all',
  meta: { showPublic: '1' },
}

const specificBanner = {
  id: 'card-1',
  title: 'One owner',
  body: 'This card',
  targetType: 'specific',
  meta: { showPublic: '1', profileId: 'profile-1' },
}

describe('readPublicAnnouncementPayload', () => {
  it('reads the global banner from data and the specific banner beside it', () => {
    expect(
      readPublicAnnouncementPayload({
        success: true,
        data: globalBanner,
        specific: specificBanner,
      })
    ).toEqual({ global: globalBanner, specific: specificBanner })
  })

  it('reads a nested global and specific payload', () => {
    expect(
      readPublicAnnouncementPayload({
        success: true,
        data: { global: globalBanner, specific: specificBanner },
      })
    ).toEqual({ global: globalBanner, specific: specificBanner })
  })

  it('drops a back-office-only banner from the public card', () => {
    expect(
      readPublicAnnouncementPayload({
        success: true,
        data: {
          ...globalBanner,
          meta: { onlyBackoffice: '1' },
        },
        specific: {
          ...specificBanner,
          meta: { onlyBackoffice: '1', showPublic: '1', profileId: 'profile-1' },
        },
      })
    ).toEqual({ global: null, specific: null })
  })
})
