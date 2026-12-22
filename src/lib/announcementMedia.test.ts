import { announcementMediaMeta, readAnnouncementMedia, readAnnouncementMediaList } from '@/lib/announcementMedia'
import { describe, expect, it } from 'vitest'

const items = [
  { url: 'https://cdn.example.com/hello.mp4', kind: 'video' as const, name: 'wish-video-1.mp4' },
  { url: 'https://cdn.example.com/voice.m4a', kind: 'audio' as const },
  { url: 'https://cdn.example.com/party.gif', kind: 'gif' as const },
]

describe('announcement media list', () => {
  it('stores several files and keeps the first one for older readers', () => {
    const meta = announcementMediaMeta(items)
    expect(meta.mediaUrl).toBe(items[0]!.url)
    expect(meta.mediaKind).toBe('video')
    expect(readAnnouncementMediaList(meta)).toEqual(items)
    expect(readAnnouncementMedia(meta)?.items).toHaveLength(3)
  })

  it('reads old single-file announcements', () => {
    expect(readAnnouncementMediaList({ mediaUrl: 'https://cdn.example.com/a.gif', mediaKind: 'gif' })).toEqual([
      { url: 'https://cdn.example.com/a.gif', kind: 'gif' },
    ])
  })

  it('drops bad entries and broken JSON', () => {
    expect(
      readAnnouncementMediaList({
        mediaList: JSON.stringify([
          { url: 'javascript:alert(1)', kind: 'video' },
          { url: 'https://x.io/a.mp3', kind: 'pdf' },
        ]),
      })
    ).toEqual([])
    expect(
      readAnnouncementMediaList({ mediaList: '{oops', mediaUrl: 'https://x.io/a.mp4', mediaKind: 'video' })
    ).toHaveLength(1)
    expect(announcementMediaMeta([])).toEqual({})
  })
})
