'use client'

import { isVideoUrl } from '@/lib/mediaUrl'
import { buildYoutubePlayerEmbedUrl, isYoutubeUrl } from '@/lib/youtubeEmbed'
import { useProfileDisplay } from '@/profile-app/lib/profileDisplayContext'
import { useResolvedSectionTitle } from '@/profile-app/lib/sectionTitleContext'
import { PublicTabFrame, V3ErrorState, V3PreviewAwareText } from '@/profile-app/sections'
import { useGetVideoExplainerQuery } from '@/redux/api'
import { ExternalLink, PlayCircle, Video } from 'lucide-react'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'

function ExplainerSectionSkeleton() {
  return (
    <div className="w-full pb-20">
      <div className="min-h-130 animate-pulse rounded-3xl border border-zinc-200 bg-zinc-200 dark:border-zinc-800/80 dark:bg-zinc-800" />
    </div>
  )
}

export const ExplainerSection = () => {
  const { cardOwnerId } = useProfileDisplay()
  const profileId = cardOwnerId?.trim() ?? ''
  const videoRef = useRef<HTMLVideoElement>(null)

  const { data, isLoading, isError } = useGetVideoExplainerQuery(profileId, { skip: !profileId })

  const sectionTitle = useResolvedSectionTitle(data?.sectionTitle, '2D Video Explainer')
  const videoUrl = data?.videoUrl?.trim() || ''
  const externalUrl = data?.externalUrl?.trim() || null
  const startSeconds = data?.startSeconds ?? 0
  const endSeconds = data?.endSeconds ?? null
  const hasUploadedVideo = Boolean(videoUrl) && isVideoUrl(videoUrl) && !isYoutubeUrl(videoUrl)
  const youtubeEmbed = useMemo(() => {
    const candidate = externalUrl || (isYoutubeUrl(videoUrl) ? videoUrl : '')
    if (!candidate) return null
    return buildYoutubePlayerEmbedUrl(candidate, {
      autoplay: false,
      muted: false,
      controls: true,
      enableJsApi: true,
      startSeconds,
      endSeconds,
    })
  }, [endSeconds, externalUrl, startSeconds, videoUrl])
  const directExternalVideo = externalUrl && !isYoutubeUrl(externalUrl) && isVideoUrl(externalUrl) ? externalUrl : null
  const fileSrc = hasUploadedVideo ? videoUrl : directExternalVideo
  const hasInline = hasUploadedVideo || Boolean(youtubeEmbed) || Boolean(directExternalVideo)
  const showInitialLoader = isLoading && !hasInline
  const showEmptyState = !isLoading && !hasInline

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const onLoaded = () => {
      if (startSeconds > 0 && video.currentTime < startSeconds) video.currentTime = startSeconds
    }
    const onTime = () => {
      if (endSeconds == null || video.currentTime < endSeconds) return
      video.pause()
      if (startSeconds > 0) video.currentTime = startSeconds
    }
    video.addEventListener('loadedmetadata', onLoaded)
    video.addEventListener('timeupdate', onTime)
    if (video.readyState >= 1) onLoaded()
    return () => {
      video.removeEventListener('loadedmetadata', onLoaded)
      video.removeEventListener('timeupdate', onTime)
    }
  }, [endSeconds, fileSrc, startSeconds])

  const handlePlayVideo = () => {
    const video = videoRef.current
    if (!video) return
    void video.play().catch(() => undefined)
    video.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  if (!profileId) return null

  const frame = (children: ReactNode) => (
    <PublicTabFrame title={sectionTitle} badgeIcon={Video} fallbackDescription="Watch a short explainer for this card.">
      {children}
    </PublicTabFrame>
  )

  if (showInitialLoader) {
    return frame(<ExplainerSectionSkeleton />)
  }

  if (isError && !hasInline) {
    return frame(<V3ErrorState sectionTitle={sectionTitle} />)
  }

  if (showEmptyState) {
    return frame(
      <div className="flex min-h-80 flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-200 bg-white/40 p-10 text-center dark:border-zinc-800/80 dark:bg-zinc-900/30">
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-100 text-[#eab308] dark:border-zinc-700 dark:bg-zinc-800/80">
          <Video size={24} />
        </div>
        <p className="max-w-md text-sm leading-relaxed font-medium text-zinc-600 dark:text-zinc-400">
          <V3PreviewAwareText published="No explainer video has been published yet." />
        </p>
      </div>
    )
  }

  return frame(
    <div className="group relative flex flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white/50 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/50">
      <div className="pointer-events-none absolute inset-0 bg-linear-to-br from-white/10 to-transparent" />
      <div className="bg-yellow-primary/10 dark:bg-yellow-primary/5 pointer-events-none absolute top-0 right-0 -mt-32 -mr-32 rounded-full p-32 blur-3xl transition-transform duration-1000 group-hover:scale-110" />

      {fileSrc ? (
        <div className="relative z-10 mb-6 h-75 w-full overflow-hidden rounded-2xl border border-zinc-200 bg-black md:h-112.5 lg:h-125 dark:border-zinc-800/80">
          <video
            ref={videoRef}
            key={fileSrc}
            src={fileSrc}
            className="h-full w-full object-contain"
            controls
            playsInline
            preload="metadata"
          />
        </div>
      ) : youtubeEmbed ? (
        <div className="relative z-10 mb-6 h-75 w-full overflow-hidden rounded-2xl border border-zinc-200 bg-black md:h-112.5 lg:h-125 dark:border-zinc-800/80">
          <iframe
            title={sectionTitle}
            src={youtubeEmbed}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>
      ) : externalUrl ? (
        <div className="relative z-10 mb-6 flex h-75 w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100 md:h-112.5 lg:h-125 dark:border-zinc-800/80 dark:bg-zinc-950">
          <Video size={48} className="text-yellow-primary" />
          <p className="max-w-md px-6 text-center text-sm font-medium text-zinc-600 dark:text-zinc-400">
            This explainer is hosted externally. Open it in a new tab to watch.
          </p>
        </div>
      ) : null}

      <div className="relative z-10 flex flex-col items-start justify-between gap-6 px-2 pb-2 md:flex-row md:items-center lg:px-4">
        <div className="inline-flex w-fit items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-[10px] font-bold tracking-wider text-zinc-600 uppercase shadow-sm backdrop-blur-sm transition-colors dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:text-zinc-300">
          <PlayCircle size={12} className="text-yellow-primary" /> {sectionTitle}
        </div>

        <div className="flex w-full shrink-0 flex-col gap-3 md:w-auto md:flex-row">
          {fileSrc ? (
            <button
              type="button"
              onClick={handlePlayVideo}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-6 py-3.5 text-sm font-bold text-white shadow-lg transition-colors hover:bg-zinc-800 hover:shadow-[0_0_20px_rgba(0,0,0,0.1)] active:scale-95 md:w-auto dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white dark:hover:shadow-[0_0_20px_rgba(255,255,255,0.2)]"
            >
              <PlayCircle size={18} /> Play Video
            </button>
          ) : null}

          {externalUrl && !youtubeEmbed && !directExternalVideo ? (
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-100 px-6 py-3.5 text-sm font-bold text-zinc-900 transition-colors hover:bg-zinc-200 active:scale-95 md:w-auto dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <ExternalLink size={18} /> Watch Externally
            </a>
          ) : null}
        </div>
      </div>
    </div>
  )
}
