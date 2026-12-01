import { PUBLIC_SECTION_NAMES } from '@/lib/vcardPublicSectionNames'
import { createDefaultVCardData } from '@/types/vcard'
import { describe, expect, it } from 'vitest'
import {
  EXPLAINER_SECTION,
  patchExplainerSectionMedia,
  readExplainerSectionMedia,
} from './vcardExplainerFromProfileMedia'

const base = createDefaultVCardData()

describe('readExplainerSectionMedia', () => {
  it('returns empty when no explainer section posts exist', () => {
    expect(readExplainerSectionMedia(base)).toEqual({
      fileUrl: '',
      externalUrl: '',
      startSeconds: 0,
      endSeconds: null,
    })
  })

  it('reads uploaded file from featuredImage', () => {
    const data = patchExplainerSectionMedia(base, { fileUrl: 'https://cdn.example.com/explainer.mp4' })
    expect(readExplainerSectionMedia(data)).toEqual({
      fileUrl: 'https://cdn.example.com/explainer.mp4',
      externalUrl: '',
      startSeconds: 0,
      endSeconds: null,
    })
  })

  it('reads YouTube URL from external url field', () => {
    const data = patchExplainerSectionMedia(base, { externalUrl: 'https://youtube.com/watch?v=abc' })
    expect(readExplainerSectionMedia(data)).toEqual({
      fileUrl: '',
      externalUrl: 'https://youtube.com/watch?v=abc',
      startSeconds: 0,
      endSeconds: null,
    })
  })
})

describe('patchExplainerSectionMedia', () => {
  it('writes explainer section posts without touching display settings', () => {
    const file = 'https://cdn.example.com/explainer.mp4'
    const next = patchExplainerSectionMedia(base, { fileUrl: file })
    const items = next.sectionPosts?.[EXPLAINER_SECTION] ?? []

    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      title: '2D Video Explainer',
      featuredImage: file,
      url: file,
      active: true,
    })
    expect(next.displaySettings?.fields?.['Intro vCard Video']?.customValue).toBeFalsy()
  })

  it('clears explainer section when both file and external url are removed', () => {
    const seeded = patchExplainerSectionMedia(base, { fileUrl: 'https://cdn.example.com/explainer.mp4' })
    const cleared = patchExplainerSectionMedia(seeded, { fileUrl: '', externalUrl: '' })
    expect(cleared.sectionPosts?.[PUBLIC_SECTION_NAMES.explainer] ?? []).toHaveLength(0)
  })

  it('keeps a single explainer row when updating (drops extras)', () => {
    const primary = {
      id: 'sec_primary',
      title: 'Primary',
      description: '',
      url: 'https://cdn.example.com/old.mp4',
      featuredImage: 'https://cdn.example.com/old.mp4',
      date: '',
      rating: '',
      location: '',
      active: true,
    }
    const extra = {
      id: 'sec_extra',
      title: 'Secondary',
      description: '',
      url: 'https://cdn.example.com/other.mp4',
      featuredImage: 'https://cdn.example.com/other.mp4',
      date: '',
      rating: '',
      location: '',
      active: true,
    }
    const withExtra = {
      ...base,
      sectionPosts: {
        [EXPLAINER_SECTION]: [primary, extra],
      },
    }
    const next = patchExplainerSectionMedia(withExtra, { fileUrl: 'https://cdn.example.com/primary.mp4' })
    const items = next.sectionPosts?.[EXPLAINER_SECTION] ?? []
    expect(items).toHaveLength(1)
    expect(items[0]?.id).toBe('sec_primary')
    expect(items[0]?.featuredImage).toBe('https://cdn.example.com/primary.mp4')
  })

  it('keeps the YouTube start and end times on the explainer row', () => {
    const seeded = patchExplainerSectionMedia(base, { externalUrl: 'https://youtube.com/watch?v=abc' })
    const next = patchExplainerSectionMedia(seeded, { startSeconds: 12, endSeconds: 40 })
    expect(readExplainerSectionMedia(next)).toMatchObject({
      externalUrl: 'https://youtube.com/watch?v=abc',
      startSeconds: 12,
      endSeconds: 40,
    })
    expect(next.sectionPosts?.[EXPLAINER_SECTION]?.[0]?.metas).toMatchObject({
      clipStart: '12',
      clipEnd: '40',
    })
  })
})
