'use client'

import { mutedAutoplayEmbedSrc, usePlayWhileVisible } from '@/profile-app/lib/usePlayWhileVisible'
import { cn } from '@/utils/cn'

type FeatureMediaEmbedProps = {
  /** Player URL from resolveEmbedVideoUrl (YouTube / Vimeo). */
  embedUrl: string
  title: string
  className?: string
  /** Start muted while this frame is on screen, and pause it when the visitor leaves. */
  playWhileVisible?: boolean
}

/**
 * YouTube / Vimeo feature media. These links are web pages, not video files, so a <video>
 * tag can't play them; owners who paste them as featured media get a real player instead.
 */
export function FeatureMediaEmbed({ embedUrl, title, className, playWhileVisible = false }: FeatureMediaEmbedProps) {
  const { rootRef, iframeRef } = usePlayWhileVisible(playWhileVisible)
  const src = playWhileVisible ? mutedAutoplayEmbedSrc(embedUrl) : embedUrl

  return (
    <div ref={rootRef} className={cn('relative aspect-video w-full overflow-hidden bg-black', className)}>
      <iframe
        ref={iframeRef}
        src={src}
        title={title}
        className="absolute inset-0 h-full w-full"
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  )
}
