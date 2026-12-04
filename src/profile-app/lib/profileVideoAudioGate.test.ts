import {
  getProfileVideoFinished,
  markOwnerProfileVideoFinished,
  markOwnerProfileVideoPlaying,
  profileVideoBlocksBackgroundAudio,
  rememberProfileVideoGate,
} from '@/profile-app/lib/profileVideoAudioGate'
import { describe, expect, it } from 'vitest'

const VIDEO = 'https://cdn.example.com/profile.mp4'

describe('profile video background-audio gate', () => {
  it('lets music start immediately when the homepage has no profile video', () => {
    rememberProfileVideoGate(null)
    expect(profileVideoBlocksBackgroundAudio()).toBe(false)
    expect(getProfileVideoFinished()).toBe(false)
  })

  it('holds music until the profile video finishes, then allows a replay to hold it again', () => {
    rememberProfileVideoGate(VIDEO)
    expect(profileVideoBlocksBackgroundAudio()).toBe(true)

    markOwnerProfileVideoFinished()
    expect(getProfileVideoFinished()).toBe(true)
    expect(profileVideoBlocksBackgroundAudio()).toBe(false)

    markOwnerProfileVideoPlaying()
    expect(profileVideoBlocksBackgroundAudio()).toBe(true)

    rememberProfileVideoGate('https://cdn.example.com/other.mp4')
    expect(getProfileVideoFinished()).toBe(false)
    expect(profileVideoBlocksBackgroundAudio()).toBe(true)
  })
})
