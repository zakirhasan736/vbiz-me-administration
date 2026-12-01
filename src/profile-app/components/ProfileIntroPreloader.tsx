'use client'

import { isIosDevice, isSafariBrowser } from '@/lib/pwa/pwaInstallEnv'
import { buildYoutubePlayerEmbedUrl, isYoutubeUrl } from '@/lib/youtubeEmbed'
import {
  buildAdaptiveIntroUrl,
  canAdaptIntroUrl,
  lowerIntroQuality,
  pickIntroQuality,
  readNetworkHints,
  type IntroQuality,
} from '@/profile-app/lib/introVideoAdaptive'
import { useProfileIntroContext } from '@/profile-app/providers/ProfileIntroProvider'
import { Loader2, Volume2, VolumeX } from 'lucide-react'
import { motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { ProfileIntroVideo } from './ProfileIntroVideo'

const DEFAULT_UNMUTE_VOLUME = 0.5
/** Keep trying autoplay; never hide the loader until playback actually starts. */
const TAP_HINT_MS = 1000
const STALL_DOWNGRADE_MS = 1800
const STALL_DOWNGRADE_SAFARI_MS = 1100
const PLAY_RETRY_MS = 500

const SPLIT_COUNT = 3
const SPLIT_STAGGER_S = 0.14
const SPLIT_DURATION_S = 0.58
const SPLIT_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

type Props = {
  videoUrl: string
  onSkip: () => void
  skipLabel?: string
  startSeconds?: number
  endSeconds?: number | null
}

function isCoarsePointerDevice() {
  if (typeof window === 'undefined') return false
  if (isIosDevice()) return true
  if (/Android/i.test(navigator.userAgent || '')) return true
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1
}

function pickInitialQuality(): IntroQuality {
  return pickIntroQuality(readNetworkHints(), {
    isMobile: isCoarsePointerDevice(),
    isSafari: isSafariBrowser() || isIosDevice(),
  })
}

function YoutubeIntroPreloader({ videoUrl, onSkip, skipLabel, startSeconds = 0, endSeconds = null }: Props) {
  const { unlockHomeMediaSound } = useProfileIntroContext()
  const [muted, setMuted] = useState(true)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const embedSrc = useMemo(
    () =>
      buildYoutubePlayerEmbedUrl(videoUrl, {
        autoplay: true,
        muted: true,
        controls: false,
        hideChrome: true,
        privacyEnhanced: true,
        enableJsApi: true,
        startSeconds,
        endSeconds,
        origin: typeof window !== 'undefined' ? window.location.origin : undefined,
      }),
    [endSeconds, startSeconds, videoUrl]
  )

  useEffect(() => {
    const failsafe = window.setTimeout(onSkip, 90_000)
    return () => window.clearTimeout(failsafe)
  }, [onSkip])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!String(event.origin || '').includes('youtube.com')) return
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
        // 0 = ended
        if (data?.event === 'onStateChange' && data?.info === 0) onSkip()
      } catch {
        /* ignore */
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [onSkip])

  const toggleMute = () => {
    const iframe = iframeRef.current
    if (!iframe?.contentWindow) return
    const next = !muted
    iframe.contentWindow.postMessage(
      JSON.stringify({ event: 'command', func: next ? 'mute' : 'unMute', args: [] }),
      '*'
    )
    setMuted(next)
    // next === true means muted; unlock home bg sound when visitor unmutes intro
    unlockHomeMediaSound(!next)
  }

  if (!embedSrc) return null

  return (
    <div
      className="vbiz-theme-scope fixed inset-0 z-200 overflow-hidden bg-black text-white"
      style={{ width: '100dvw', height: '100dvh' }}
    >
      {/* Scale/crop the iframe so YouTube title, logo, and watermark sit outside the viewport. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <iframe
          ref={iframeRef}
          title="Intro video"
          src={embedSrc}
          allow="autoplay; encrypted-media"
          tabIndex={-1}
          className="absolute top-1/2 left-1/2 border-0"
          style={{
            width: '100vw',
            height: '56.25vw',
            minHeight: '100vh',
            minWidth: '177.78vh',
            transform: 'translate(-50%, -50%) scale(1.35)',
          }}
        />
      </div>
      {/* Soft edge masks — catch residual YouTube chrome if scale is not enough on odd aspect ratios. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-linear-to-b from-black via-black/80 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-linear-to-t from-black via-black/80 to-transparent" />
      <div className="absolute right-4 bottom-4 z-30 flex items-center gap-3 sm:right-6 sm:bottom-6">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute intro video' : 'Mute intro video'}
          className="vbiz-preloader-btn flex h-11 w-11 shrink-0 items-center justify-center border transition-colors"
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button
          type="button"
          onClick={onSkip}
          className="vbiz-preloader-btn shrink-0 border px-5 py-2.5 text-sm font-semibold transition-colors"
        >
          {skipLabel}
        </button>
      </div>
    </div>
  )
}

function FileIntroPreloader({
  videoUrl,
  onSkip,
  skipLabel = 'Skip intro',
  startSeconds = 0,
  endSeconds = null,
}: Props) {
  const { unlockHomeMediaSound } = useProfileIntroContext()
  const originalSrc = videoUrl.trim()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [srcKey, setSrcKey] = useState(originalSrc)
  const [quality, setQuality] = useState<IntroQuality>(() => pickInitialQuality())
  const isSafariLike = isSafariBrowser() || isIosDevice()
  const [useOriginal, setUseOriginal] = useState(false)
  const [isMuted, setIsMuted] = useState(true)
  const [volume, setVolume] = useState(0)
  const [ready, setReady] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [curtainsDone, setCurtainsDone] = useState(false)
  const [needsTap, setNeedsTap] = useState(false)
  const lastDropAtRef = useRef(0)
  const userUnmutedRef = useRef(false)

  const playbackSrc = useMemo(() => {
    if (useOriginal) return originalSrc
    return buildAdaptiveIntroUrl(originalSrc, quality)
  }, [originalSrc, quality, useOriginal])

  if (originalSrc !== srcKey) {
    setSrcKey(originalSrc)
    setQuality(pickInitialQuality())
    setUseOriginal(false)
    setReady(false)
    setRevealed(false)
    setCurtainsDone(false)
    setNeedsTap(false)
  }

  // Warm the CDN edge / browser cache before the <video> element mounts the same URL.
  useEffect(() => {
    if (!playbackSrc || !canAdaptIntroUrl(originalSrc)) return
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'video'
    link.href = playbackSrc.split('#')[0] || playbackSrc
    link.type = 'video/mp4'
    document.head.appendChild(link)
    return () => {
      link.remove()
    }
  }, [originalSrc, playbackSrc])

  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    const onLoaded = () => {
      if (startSeconds > 0 && el.currentTime < startSeconds) el.currentTime = startSeconds
    }
    const onTime = () => {
      if (endSeconds != null && el.currentTime >= endSeconds) onSkip()
    }
    el.addEventListener('loadedmetadata', onLoaded)
    el.addEventListener('timeupdate', onTime)
    if (el.readyState >= 1) onLoaded()
    return () => {
      el.removeEventListener('loadedmetadata', onLoaded)
      el.removeEventListener('timeupdate', onTime)
    }
  }, [endSeconds, onSkip, playbackSrc, startSeconds])

  const kickPlay = useCallback(() => {
    const el = videoRef.current
    if (!el) return
    el.playsInline = true
    // Autoplay retries must not re-mute after the visitor explicitly unmuted.
    if (!userUnmutedRef.current) {
      el.muted = true
      el.defaultMuted = true
    }
    const result = el.play()
    if (result && typeof result.then === 'function') {
      void result
        .then(() => {
          setReady(true)
          setNeedsTap(false)
        })
        .catch(() => {
          setNeedsTap(true)
        })
    }
  }, [])

  const dropQualityOrOriginal = useCallback(() => {
    const now = Date.now()
    if (now - lastDropAtRef.current < 400) return
    lastDropAtRef.current = now

    const next = lowerIntroQuality(quality)
    if (!useOriginal && playbackSrc !== originalSrc && next) {
      setQuality(next)
      setReady(false)
      return
    }
    if (!useOriginal && playbackSrc !== originalSrc) {
      setUseOriginal(true)
      setReady(false)
    }
  }, [originalSrc, playbackSrc, quality, useOriginal])

  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const prevHtmlOverflow = html.style.overflow
    const prevBodyOverflow = body.style.overflow

    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'

    return () => {
      html.style.overflow = prevHtmlOverflow
      body.style.overflow = prevBodyOverflow
    }
  }, [])

  useEffect(() => {
    const el = videoRef.current
    if (!el) return

    let playing = false
    const markPlaying = () => {
      if (playing) return
      playing = true
      setReady(true)
      setNeedsTap(false)
    }

    const onCanPlay = () => {
      kickPlay()
    }

    kickPlay()
    el.addEventListener('loadedmetadata', kickPlay)
    el.addEventListener('loadeddata', kickPlay)
    el.addEventListener('canplay', onCanPlay)
    el.addEventListener('playing', markPlaying)

    const tapTimer = window.setTimeout(() => {
      if (el.paused) setNeedsTap(true)
    }, TAP_HINT_MS)

    const stallTimer = window.setTimeout(
      () => {
        if (!playing) dropQualityOrOriginal()
      },
      isSafariLike ? STALL_DOWNGRADE_SAFARI_MS : STALL_DOWNGRADE_MS
    )

    const retryTimer = window.setInterval(() => {
      if (!playing) kickPlay()
    }, PLAY_RETRY_MS)

    return () => {
      el.removeEventListener('loadedmetadata', kickPlay)
      el.removeEventListener('loadeddata', kickPlay)
      el.removeEventListener('canplay', onCanPlay)
      el.removeEventListener('playing', markPlaying)
      window.clearTimeout(tapTimer)
      window.clearTimeout(stallTimer)
      window.clearInterval(retryTimer)
    }
  }, [playbackSrc, kickPlay, dropQualityOrOriginal, isSafariLike])

  useEffect(() => {
    if (!ready) return
    kickPlay()
    const revealTimer = window.setTimeout(() => setRevealed(true), 40)
    return () => window.clearTimeout(revealTimer)
  }, [ready, kickPlay])

  const handleUserPlay = () => {
    const el = videoRef.current
    if (!el) return
    if (!userUnmutedRef.current) {
      el.muted = true
    }
    void el
      .play()
      .then(() => {
        setReady(true)
        setRevealed(true)
        setNeedsTap(false)
      })
      .catch(() => {
        dropQualityOrOriginal()
        setNeedsTap(true)
      })
  }

  const applyVolume = (nextVolume: number) => {
    const el = videoRef.current
    if (!el) return

    const clamped = Math.max(0, Math.min(1, nextVolume))
    el.volume = clamped
    setVolume(clamped)

    if (clamped === 0) {
      userUnmutedRef.current = false
      el.muted = true
      el.defaultMuted = true
      el.setAttribute('muted', '')
      setIsMuted(true)
      unlockHomeMediaSound(false)
      return
    }

    userUnmutedRef.current = true
    el.muted = false
    el.defaultMuted = false
    el.removeAttribute('muted')
    setIsMuted(false)
    unlockHomeMediaSound(true)
    // iOS/Safari often pauses when leaving muted autoplay — resume in this tap.
    if (el.paused) {
      void el.play().catch(() => undefined)
    }
  }

  const toggleMute = () => {
    const el = videoRef.current
    if (!el) return

    if (isMuted) {
      const nextVolume = volume > 0 ? volume : DEFAULT_UNMUTE_VOLUME
      applyVolume(nextVolume)
      return
    }

    userUnmutedRef.current = false
    el.muted = true
    el.defaultMuted = true
    el.setAttribute('muted', '')
    setIsMuted(true)
    unlockHomeMediaSound(false)
  }

  const handleVolumeSeek = (e: MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const rect = e.currentTarget.getBoundingClientRect()
    const nextVolume = (e.clientX - rect.left) / rect.width
    applyVolume(nextVolume)
  }

  if (!originalSrc) return null

  const volumePercent = Math.round(volume * 100)

  return (
    <div
      className="vbiz-theme-scope fixed inset-0 z-200 overflow-hidden bg-black text-white"
      style={{ width: '100dvw', height: '100dvh' }}
    >
      <ProfileIntroVideo
        key={playbackSrc}
        ref={videoRef}
        src={playbackSrc}
        shouldPlay
        muted={isMuted}
        qualityLabel={`${quality}p`}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 md:object-contain ${
          revealed ? 'opacity-100' : 'opacity-[0.02]'
        }`}
        onEnded={onSkip}
        onCanPlay={kickPlay}
        onPlaying={() => {
          setReady(true)
          setNeedsTap(false)
        }}
        onWaiting={() => {
          if (!revealed) setNeedsTap(false)
        }}
        onError={() => {
          dropQualityOrOriginal()
          setNeedsTap(true)
        }}
        onPlayError={() => setNeedsTap(true)}
      />

      {!curtainsDone ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex">
          {Array.from({ length: SPLIT_COUNT }, (_, index) => (
            <div key={index} className="relative h-full min-w-0 flex-1 overflow-hidden">
              <motion.div
                className="absolute inset-x-0 top-0 bg-black"
                initial={{ height: '100%' }}
                animate={{ height: revealed ? '0%' : '100%' }}
                transition={{
                  duration: SPLIT_DURATION_S,
                  delay: revealed ? index * SPLIT_STAGGER_S : 0,
                  ease: SPLIT_EASE,
                }}
                onAnimationComplete={() => {
                  if (revealed && index === SPLIT_COUNT - 1) setCurtainsDone(true)
                }}
              />
            </div>
          ))}
        </div>
      ) : null}

      {!revealed ? (
        <button
          type="button"
          onClick={handleUserPlay}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80"
        >
          <Loader2 size={32} className="vbiz-pin animate-spin opacity-70" />
          <p className="vbiz-description mt-3 text-xs font-medium tracking-wide">
            {needsTap ? 'Tap to play intro' : 'Loading intro…'}
          </p>
        </button>
      ) : null}

      <div className="absolute right-4 bottom-4 z-30 flex items-center gap-3 sm:right-6 sm:bottom-6">
        <div
          className={`overflow-hidden transition-all duration-300 ease-out ${isMuted ? 'max-w-0 opacity-0' : 'max-w-40 opacity-100 sm:max-w-48'}`}
          aria-hidden={isMuted}
        >
          <div
            role="slider"
            tabIndex={isMuted ? -1 : 0}
            aria-label="Intro video volume"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={volumePercent}
            onClick={handleVolumeSeek}
            onKeyDown={(e) => {
              if (isMuted) return
              if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault()
                applyVolume(volume - 0.05)
              }
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault()
                applyVolume(volume + 0.05)
              }
            }}
            className="group/vol relative h-1.5 w-28 cursor-pointer overflow-hidden rounded-full bg-white/20 sm:w-36"
          >
            <div
              className="absolute top-0 left-0 h-full bg-white transition-[width] duration-100 ease-linear"
              style={{ width: `${volumePercent}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Unmute intro video' : 'Mute intro video'}
          className="vbiz-preloader-btn flex h-11 w-11 shrink-0 items-center justify-center border transition-colors"
        >
          {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>

        <button
          type="button"
          onClick={onSkip}
          className="vbiz-preloader-btn shrink-0 border px-5 py-2.5 text-sm font-semibold transition-colors"
        >
          {skipLabel}
        </button>
      </div>
    </div>
  )
}

export function ProfileIntroPreloader({ videoUrl, onSkip, skipLabel = 'Skip intro' }: Props) {
  const src = videoUrl.trim()
  if (!src) return null
  if (isYoutubeUrl(src)) {
    return <YoutubeIntroPreloader videoUrl={src} onSkip={onSkip} skipLabel={skipLabel} />
  }
  return <FileIntroPreloader videoUrl={src} onSkip={onSkip} skipLabel={skipLabel} />
}
