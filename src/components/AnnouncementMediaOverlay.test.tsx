import { AnnouncementMediaOverlay } from '@/components/AnnouncementMediaOverlay'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

describe('AnnouncementMediaOverlay', () => {
  it('shows every file of the announcement, with only the first playing by itself', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    act(() =>
      root.render(
        <AnnouncementMediaOverlay
          open
          url="https://cdn.example.com/hello.mp4"
          kind="video"
          items={[
            { url: 'https://cdn.example.com/hello.mp4', kind: 'video' },
            { url: 'https://cdn.example.com/voice.m4a', kind: 'audio' },
            { url: 'https://cdn.example.com/party.gif', kind: 'gif' },
          ]}
          onClose={() => {}}
        />
      )
    )
    const video = document.querySelector('[data-testid="announcement-media-video"] video') as HTMLVideoElement
    const audio = document.querySelector('[data-testid="announcement-media-audio"] audio') as HTMLAudioElement
    expect(video.autoplay).toBe(true)
    expect(video.muted).toBe(false)
    expect(audio.autoplay).toBe(false)
    expect(document.querySelector('[data-testid="announcement-media-gif"] img')).not.toBeNull()
    act(() => root.unmount())
    host.remove()
  })
})
