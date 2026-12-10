'use client'

import { useEffect, useRef } from 'react'

function postPlayerCommand(iframe: HTMLIFrameElement, playing: boolean) {
  const win = iframe.contentWindow
  if (!win) return
  win.postMessage(JSON.stringify({ event: 'command', func: playing ? 'playVideo' : 'pauseVideo', args: [] }), '*')
  win.postMessage(JSON.stringify({ method: playing ? 'play' : 'pause' }), '*')
}

/**
 * Plays a file or embed only while it is on screen and the page is visible.
 * The first start is muted so the browser allows autoplay. A later unmute is kept.
 */
export function usePlayWhileVisible(active: boolean) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  useEffect(() => {
    if (!active) return
    const root = rootRef.current ?? videoRef.current ?? iframeRef.current
    const video = videoRef.current
    const iframe = iframeRef.current
    if (!root) return

    let onScreen = false
    let primed = false

    const sync = () => {
      const shouldPlay = onScreen && document.visibilityState !== 'hidden'
      if (video) {
        if (!shouldPlay) {
          video.pause()
          return
        }
        if (!primed) {
          video.muted = true
          primed = true
        }
        const pending = video.play()
        void pending?.catch(() => undefined)
        return
      }
      if (iframe) postPlayerCommand(iframe, shouldPlay)
    }

    const onVisible = () => sync()
    document.addEventListener('visibilitychange', onVisible)

    let observer: IntersectionObserver | null = null
    if (typeof IntersectionObserver === 'undefined') {
      onScreen = true
      sync()
    } else {
      observer = new IntersectionObserver(
        ([entry]) => {
          onScreen = Boolean(entry?.isIntersecting && (entry.intersectionRatio ?? 0) >= 0.35)
          sync()
        },
        { threshold: [0, 0.35, 0.6] }
      )
      observer.observe(root)
    }

    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisible)
      video?.pause()
      if (iframe) postPlayerCommand(iframe, false)
    }
  }, [active])

  return { rootRef, videoRef, iframeRef }
}

/** Muted autoplay params. Browsers block an audible start without a tap. */
export function mutedAutoplayEmbedSrc(embedUrl: string): string {
  const parsed = new URL(embedUrl)
  parsed.searchParams.set('autoplay', '1')
  parsed.searchParams.set('mute', '1')
  parsed.searchParams.set('playsinline', '1')
  const host = parsed.hostname.toLowerCase()
  if (host.includes('youtube')) {
    parsed.searchParams.set('enablejsapi', '1')
    parsed.searchParams.set('rel', '0')
  }
  if (host.includes('vimeo')) {
    parsed.searchParams.set('muted', '1')
    parsed.searchParams.set('autopause', '0')
  }
  return parsed.toString()
}
