'use client'

import { MediaClipSecondsFields } from '@/components/vcard/MediaClipSecondsFields'
import { formatClipClock } from '@/lib/mediaClip'
import { isVideoUrl } from '@/lib/mediaUrl'
import { extractYoutubeVideoId, isYoutubeUrl } from '@/lib/youtubeEmbed'
import { useEffect, useRef, useState } from 'react'

type YoutubePlayer = {
  getCurrentTime: () => number
  destroy: () => void
}

type YoutubeApi = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string
      width?: string
      height?: string
      playerVars?: Record<string, string | number>
      events?: { onReady?: () => void }
    }
  ) => YoutubePlayer
}

declare global {
  interface Window {
    YT?: YoutubeApi
    onYouTubeIframeAPIReady?: () => void
  }
}

let youtubeApiPromise: Promise<void> | null = null

function ensureYoutubeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (window.YT?.Player) return Promise.resolve()
  if (youtubeApiPromise) return youtubeApiPromise
  youtubeApiPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve()
    }
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      document.body.appendChild(script)
    }
  })
  return youtubeApiPromise
}

type Props = {
  sourceUrl: string
  startSeconds: number
  endSeconds: number | null
  onChange: (clip: { startSeconds: number; endSeconds: number | null }) => void
  inputClassName: string
  labelClassName?: string
  previewTitle: string
}

function markTime(seconds: number): number {
  return Math.max(0, Math.round(seconds))
}

/** Preview player with Set start / Set end, plus 00:00:00 time fields. */
export function MediaClipEditor({
  sourceUrl,
  startSeconds,
  endSeconds,
  onChange,
  inputClassName,
  labelClassName,
  previewTitle,
}: Props) {
  const trimmed = sourceUrl.trim()
  const youtubeId = isYoutubeUrl(trimmed) ? extractYoutubeVideoId(trimmed) : null
  const directVideo = !youtubeId && isVideoUrl(trimmed) && !/youtu\.?be|vimeo|dailymotion/i.test(trimmed) ? trimmed : ''
  const hostRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YoutubePlayer | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playhead, setPlayhead] = useState(0)

  useEffect(() => {
    const container = hostRef.current
    if (!youtubeId || !container) return
    let cancelled = false
    let player: YoutubePlayer | null = null
    const mount = document.createElement('div')
    mount.className = 'h-full w-full'
    container.replaceChildren(mount)
    void ensureYoutubeApi().then(() => {
      if (cancelled || !container.isConnected || !window.YT?.Player) return
      player = new window.YT.Player(mount, {
        videoId: youtubeId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 0,
          rel: 0,
          modestbranding: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            playerRef.current = player
          },
        },
      })
      playerRef.current = player
    })
    return () => {
      cancelled = true
      playerRef.current = null
      try {
        player?.destroy()
      } catch {
        /* player already removed */
      }
      container.replaceChildren()
    }
  }, [youtubeId])

  useEffect(() => {
    if (!youtubeId && !directVideo) return
    const tick = window.setInterval(() => {
      if (directVideo) {
        setPlayhead(videoRef.current?.currentTime || 0)
        return
      }
      try {
        const current = playerRef.current?.getCurrentTime?.()
        if (typeof current === 'number' && Number.isFinite(current)) setPlayhead(current)
      } catch {
        /* player is not ready yet */
      }
    }, 400)
    return () => window.clearInterval(tick)
  }, [directVideo, youtubeId])

  const apply = (which: 'start' | 'end') => {
    let raw = playhead
    try {
      raw = directVideo ? videoRef.current?.currentTime || 0 : playerRef.current?.getCurrentTime?.() || playhead
    } catch {
      raw = playhead
    }
    const at = markTime(raw)
    if (which === 'start') {
      onChange({ startSeconds: at, endSeconds })
      return
    }
    onChange({ startSeconds, endSeconds: at > 0 ? at : null })
  }

  const hasPlayer = Boolean(youtubeId || directVideo)

  return (
    <div className="space-y-3">
      {directVideo ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-black dark:border-white/10">
          <video
            ref={videoRef}
            key={directVideo}
            src={directVideo}
            controls
            playsInline
            preload="metadata"
            className="aspect-video w-full"
            onTimeUpdate={(event) => setPlayhead(event.currentTarget.currentTime)}
          />
        </div>
      ) : youtubeId ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-black dark:border-white/10">
          <div ref={hostRef} title={previewTitle} className="aspect-video w-full" />
        </div>
      ) : null}

      {hasPlayer ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-bold tracking-wide text-slate-600 tabular-nums dark:border-white/10 dark:bg-[#0b0f19] dark:text-slate-200">
            Now {formatClipClock(playhead)}
          </span>
          <button
            type="button"
            onClick={() => apply('start')}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-bold text-slate-700 transition-colors hover:border-slate-300 dark:border-white/10 dark:bg-[#0b0f19] dark:text-white"
          >
            Set start
          </button>
          <button
            type="button"
            onClick={() => apply('end')}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-bold text-slate-700 transition-colors hover:border-slate-300 dark:border-white/10 dark:bg-[#0b0f19] dark:text-white"
          >
            Set end
          </button>
        </div>
      ) : null}

      <MediaClipSecondsFields
        startSeconds={startSeconds}
        endSeconds={endSeconds}
        onChange={onChange}
        inputClassName={inputClassName}
        labelClassName={labelClassName}
      />
    </div>
  )
}
