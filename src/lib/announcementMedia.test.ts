import { describe, expect, it } from 'vitest'
import { announcementMediaKindFromFile, readAnnouncementMedia } from './announcementMedia'

describe('announcement media', () => {
  it('reads audio, video, and gif attachments and ignores text-only notices', () => {
    expect(readAnnouncementMedia({ mediaUrl: 'https://cdn.example/a.mp3', mediaKind: 'audio' })).toEqual({
      url: 'https://cdn.example/a.mp3',
      kind: 'audio',
    })
    expect(readAnnouncementMedia({ mediaUrl: 'https://cdn.example/a.mp4', mediaKind: 'video' })?.kind).toBe('video')
    expect(readAnnouncementMedia({ mediaUrl: 'https://cdn.example/a.gif', mediaKind: 'gif' })?.kind).toBe('gif')
    expect(readAnnouncementMedia({ showPublic: '1' })).toBeNull()
    expect(readAnnouncementMedia({ mediaUrl: 'https://cdn.example/a.pdf', mediaKind: 'pdf' })).toBeNull()
  })

  it('classifies an uploaded gif, video, or audio file', () => {
    expect(announcementMediaKindFromFile({ name: 'hello.gif', type: 'image/gif' })).toBe('gif')
    expect(announcementMediaKindFromFile({ name: 'clip.mp4', type: 'video/mp4' })).toBe('video')
    expect(announcementMediaKindFromFile({ name: 'note.mp3', type: 'audio/mpeg' })).toBe('audio')
    expect(announcementMediaKindFromFile({ name: 'notes.pdf', type: 'application/pdf' })).toBeNull()
  })
})
