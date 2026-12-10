'use client'

import { useAppSelector } from '@/hooks/redux'
import { audioFromDisplaySettings } from '@/lib/backgroundAudio/audioFromDisplaySettings'
import { isVideoUrl } from '@/lib/mediaUrl'
import { BackgroundAudio } from '@/profile-app/components/BackgroundAudio'
import { useProfileDisplay } from '@/profile-app/lib/profileDisplayContext'
import {
  getProfileVideoFinished,
  rememberProfileVideoGate,
  subscribeProfileVideoFinished,
} from '@/profile-app/lib/profileVideoAudioGate'
import { resolveProfileAvatarSrc } from '@/profile-app/profilePublicProps'
import { useProfileIntroContext } from '@/profile-app/providers/ProfileIntroProvider'
import { selectProfileMediaBySlug } from '@/redux/features/myCard/myCard.selectors'
import { useMemo, useSyncExternalStore } from 'react'

type Props = {
  profileSlug?: string
  shareSlug?: string
}

export function ProfileBackgroundAudio({ profileSlug, shareSlug }: Props) {
  const slug = (profileSlug ?? shareSlug ?? '').trim()
  const fromApi = useAppSelector((state) => (slug ? selectProfileMediaBySlug(state, slug)?.audio : null))
  const { design, embedded, previewActive, settings, homeMedia } = useProfileDisplay()
  const { introAllowed } = useProfileIntroContext()
  const profileSrc = resolveProfileAvatarSrc(homeMedia.profileMedia, homeMedia.introVideo || undefined)
  const profileIsVideo = Boolean(profileSrc) && isVideoUrl(profileSrc)
  if (typeof window !== 'undefined') rememberProfileVideoGate(profileIsVideo ? profileSrc : null)
  const profileVideoFinished = useSyncExternalStore(subscribeProfileVideoFinished, getProfileVideoFinished, () => false)

  const fromDisplay = useMemo(() => audioFromDisplaySettings(settings), [settings])
  // Live editor + public card: prefer Home Media display fields so fresh uploads/YouTube links play immediately.
  // Fall back to API so published YouTube BG music still plays even if display snapshot lags.
  const audio = fromDisplay || fromApi || null
  const homepageOpen = introAllowed && previewActive
  // No profile video: music starts when the homepage opens. A profile video plays once first.
  const readyToPlay = homepageOpen && (!profileIsVideo || profileVideoFinished)

  return <BackgroundAudio audio={audio} design={design} embedded={embedded} readyToPlay={readyToPlay} />
}
