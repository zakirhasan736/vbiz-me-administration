'use client'

import { CrmAudioRecorder } from '@/components/crm/CrmAudioRecorder'
import { CrmVideoRecorderModal } from '@/components/crm/CrmVideoRecorderModal'
import { SkeletonImage, SkeletonVideo } from '@/components/media/SkeletonMedia'
import { AvatarMediaFramePreview } from '@/components/vcard/AvatarMediaFramePreview'
import {
  allowedKindsFromAccept,
  classifyPastedMediaUrl,
  normalizePastedMediaUrl,
  resolveEmbedVideoUrl,
  validatePastedMediaUrl,
} from '@/lib/media/pastedMediaUrl'
import type { ProfileMediaFrame } from '@/lib/media/profileMediaFrame'
import { resolvePastedFeatureImage } from '@/lib/media/resolvePastedFeatureImage'
import {
  mediaNeedsClientOptimize,
  MediaUploadError,
  uploadMediaWithProgress,
} from '@/lib/media/uploadMediaWithProgress'
import { isVideoUrl } from '@/lib/mediaUrl'
import { cn } from '@/utils/cn'
import {
  FileAudio,
  FileIcon,
  FileText,
  FileVideo,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'

export type MediaUploadResult = {
  url: string
  fileName: string
  publicId?: string
  mimeType?: string
}

export type MediaFileUploaderProps = {
  value?: string | null
  fileName?: string | null
  onChange: (next: MediaUploadResult | null) => void
  profileId?: string | null
  attachmentType?: string
  /** MIME / extension accept string. Defaults to images, video, audio, and common docs. */
  accept?: string
  label?: string
  hint?: string
  className?: string
  disabled?: boolean
  allowUrlPaste?: boolean
  /** Visual accent for borders/focus (matches section themes). */
  accent?: 'teal' | 'primary' | 'violet' | 'sky' | 'rose'
  /** Drag crop for featured images and videos. */
  mediaFrame?: ProfileMediaFrame | null
  onMediaFrameChange?: (frame: ProfileMediaFrame | null) => void
  /**
   * Show "Record audio" and "Record video" next to upload (same recorders as Wish & Outreach). The
   * recording is uploaded like a picked file and replaces the current one.
   */
  recordable?: boolean
}

const DEFAULT_ACCEPT = [
  'image/*',
  'video/*',
  'audio/*',
  'application/pdf',
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.zip',
  '.txt',
].join(',')

const accentMap = {
  teal: {
    ring: 'focus-within:border-teal-500 focus-within:ring-teal-500',
    icon: 'text-teal-600 dark:text-teal-400',
    btn: 'group-hover/drop:text-teal-600 dark:group-hover/drop:text-teal-400',
    borderHover: 'hover:border-teal-400/60 dark:hover:border-teal-500/40',
    bar: 'bg-teal-500',
    inputFocus: 'focus:border-teal-500 focus:ring-1 focus:ring-teal-500',
  },
  primary: {
    ring: 'focus-within:border-primary-500 focus-within:ring-primary-500',
    icon: 'text-primary-600 dark:text-primary-400',
    btn: 'group-hover/drop:text-primary-600 dark:group-hover/drop:text-primary-400',
    borderHover: 'hover:border-primary-400/60 dark:hover:border-primary-500/40',
    bar: 'bg-primary-500',
    inputFocus: 'focus:border-primary-500 focus:ring-1 focus:ring-primary-500',
  },
  violet: {
    ring: 'focus-within:border-violet-500 focus-within:ring-violet-500',
    icon: 'text-violet-600 dark:text-violet-400',
    btn: 'group-hover/drop:text-violet-600 dark:group-hover/drop:text-violet-400',
    borderHover: 'hover:border-violet-400/60 dark:hover:border-violet-500/40',
    bar: 'bg-violet-500',
    inputFocus: 'focus:border-violet-500 focus:ring-1 focus:ring-violet-500',
  },
  sky: {
    ring: 'focus-within:border-sky-500 focus-within:ring-sky-500',
    icon: 'text-sky-600 dark:text-sky-400',
    btn: 'group-hover/drop:text-sky-600 dark:group-hover/drop:text-sky-400',
    borderHover: 'hover:border-sky-400/60 dark:hover:border-sky-500/40',
    bar: 'bg-sky-500',
    inputFocus: 'focus:border-sky-500 focus:ring-1 focus:ring-sky-500',
  },
  rose: {
    ring: 'focus-within:border-rose-500 focus-within:ring-rose-500',
    icon: 'text-rose-600 dark:text-rose-400',
    btn: 'group-hover/drop:text-rose-600 dark:group-hover/drop:text-rose-400',
    borderHover: 'hover:border-rose-400/60 dark:hover:border-rose-500/40',
    bar: 'bg-rose-500',
    inputFocus: 'focus:border-rose-500 focus:ring-1 focus:ring-rose-500',
  },
} as const

/** True when accept is video-only (no image/pdf/audio wildcards). */
function isVideoOnlyAccept(accept: string): boolean {
  const tokens = accept
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
  if (tokens.length === 0) return false
  const allowsNonVideo = tokens.some(
    (t) =>
      t === 'image/*' ||
      t.startsWith('image/') ||
      t === 'audio/*' ||
      t.startsWith('audio/') ||
      t === 'application/pdf' ||
      t === '.pdf' ||
      t === '*/*'
  )
  if (allowsNonVideo) return false
  return tokens.every((t) => t === 'video/*' || t.startsWith('video/') || /^\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(t))
}

function isLikelyImageUrl(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return false
  if (/^data:image\//i.test(trimmed)) return true
  const path = trimmed.split('?')[0]?.split('#')[0] || trimmed
  return /\.(png|jpe?g|gif|webp|avif|svg|bmp)(\?|#|$)/i.test(path)
}

function isVideoFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase()
  if (mime.startsWith('video/')) return true
  return /\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(file.name)
}

function acceptAllowsAudio(accept: string): boolean {
  return accept
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .some((t) => t === 'audio/*' || t.startsWith('audio/') || t === '*/*' || /^\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(t))
}

function isAudioFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase()
  if (mime.startsWith('audio/')) return true
  return /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name)
}

function guessKind(
  url: string,
  mimeType?: string | null,
  fileName?: string | null,
  /** A pasted link with no recognizable extension is shown as an image when the field accepts images. */
  unknownAsImage = false
) {
  const mime = (mimeType || '').toLowerCase()
  if (!mime) {
    const pasted = classifyPastedMediaUrl(url)
    if (pasted === 'embed') return 'embed'
    if (pasted === 'image') return 'image'
    if (pasted === 'unknown' && unknownAsImage && /^https?:\/\//i.test(url.trim())) return 'image'
  }
  const name = (fileName || url.split('?')[0] || '').toLowerCase()
  const haystack = `${url} ${name}`.toLowerCase()
  if (
    mime.startsWith('video/') ||
    /\.(mp4|webm|mov|m4v|ogg|ogv)(\?|#|$)/i.test(haystack) ||
    /\/video\/upload\//i.test(url)
  ) {
    return 'video'
  }
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(name)) return 'image'
  if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(name)) return 'audio'
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  return 'file'
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function MediaFileUploader({
  value,
  fileName,
  onChange,
  profileId,
  attachmentType,
  accept = DEFAULT_ACCEPT,
  label = 'Media file',
  hint,
  className,
  disabled = false,
  allowUrlPaste = true,
  accent = 'primary',
  mediaFrame = null,
  onMediaFrameChange,
  recordable = false,
}: MediaFileUploaderProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadStage, setUploadStage] = useState<'preparing' | 'uploading' | null>(null)
  const [progress, setProgress] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [localPreview, setLocalPreview] = useState<string | null>(null)
  const [localMime, setLocalMime] = useState<string | null>(null)
  const [urlDraft, setUrlDraft] = useState('')
  const [checkingUrl, setCheckingUrl] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [audioRecording, setAudioRecording] = useState(false)
  const [videoRecorderOpen, setVideoRecorderOpen] = useState(false)

  const styles = accentMap[accent]
  const videoOnly = isVideoOnlyAccept(accept)
  const savedUrl = (value || '').trim()
  const displayUrl = localPreview || savedUrl
  const displayName = fileName || (savedUrl ? savedUrl.split('/').pop()?.split('?')[0] : '') || ''
  const uploadLabel = uploadStage === 'preparing' ? 'Optimizing…' : 'Uploading…'
  const acceptsImages = allowedKindsFromAccept(accept).image
  const kind = useMemo(
    () => (displayUrl ? guessKind(displayUrl, localMime, displayName, acceptsImages) : null),
    [displayUrl, localMime, displayName, acceptsImages]
  )
  const embedUrl = kind === 'embed' ? resolveEmbedVideoUrl(displayUrl) : null

  useEffect(() => {
    return () => {
      if (localPreview?.startsWith('blob:')) URL.revokeObjectURL(localPreview)
    }
  }, [localPreview])

  const clearLocalPreview = useCallback(() => {
    setLocalPreview((prev) => {
      if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev)
      return null
    })
    setLocalMime(null)
  }, [])

  const applyUpload = useCallback(
    async (file: File) => {
      if (disabled) return

      if (videoOnly && !isVideoFile(file)) {
        setError('Only video files are allowed for this field.')
        return
      }

      if (!acceptAllowsAudio(accept) && isAudioFile(file)) {
        setError('Audio files are not allowed for this field.')
        return
      }

      setError(null)

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      clearLocalPreview()
      const blobUrl = URL.createObjectURL(file)
      setLocalPreview(blobUrl)
      setLocalMime(file.type)
      setUploading(true)
      setUploadStage(mediaNeedsClientOptimize(file) ? 'preparing' : 'uploading')
      setProgress(0)

      try {
        const result = await uploadMediaWithProgress({
          file,
          profileId: profileId || undefined,
          attachmentType,
          signal: controller.signal,
          onStatus: setUploadStage,
          onProgress: setProgress,
        })
        clearLocalPreview()
        onChange({
          url: result.url,
          fileName: result.fileName || file.name,
          publicId: result.publicId,
          mimeType: result.mimeType || file.type,
        })
      } catch (err) {
        if (controller.signal.aborted) return
        const message =
          err instanceof MediaUploadError ? err.message : err instanceof Error ? err.message : 'Upload failed'
        setError(message)
        // Keep local blob preview for UX; do not persist blob: URLs to parent state.
      } finally {
        if (abortRef.current === controller) abortRef.current = null
        setUploading(false)
        setUploadStage(null)
      }
    },
    [accept, attachmentType, clearLocalPreview, disabled, onChange, profileId, videoOnly]
  )

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    void applyUpload(file)
  }

  const remove = () => {
    if (disabled || clearing) return
    void (async () => {
      const urlToClear = savedUrl && !savedUrl.startsWith('blob:') ? savedUrl : ''
      abortRef.current?.abort()
      setError(null)
      setUploading(false)
      setUploadStage(null)
      setProgress(0)
      clearLocalPreview()
      setUrlDraft('')
      if (inputRef.current) inputRef.current.value = ''
      onChange(null)
      onMediaFrameChange?.(null)

      if (profileId && attachmentType && urlToClear) {
        setClearing(true)
        try {
          const { clearProfileMediaAttachment } = await import('@/lib/media/clearProfileMediaAttachment')
          await clearProfileMediaAttachment({
            profileId,
            attachmentType,
            url: urlToClear,
          })
        } catch {
          setError('Removed from the editor, but server delete failed. Save the card or try Remove again.')
        } finally {
          setClearing(false)
        }
      }
    })()
  }

  const applyUrl = async () => {
    const next = normalizePastedMediaUrl(urlDraft)
    if (!next) {
      setError('Paste a full link that starts with https://')
      return
    }

    if (videoOnly && (isLikelyImageUrl(next) || !isVideoUrl(next))) {
      setError('Only video URLs are allowed for this field.')
      return
    }

    // Same file types the upload button accepts (e.g. an image-only field rejects video links).
    const allowed = allowedKindsFromAccept(accept)
    const typeError = validatePastedMediaUrl(next, allowed)
    if (typeError) {
      setError(typeError)
      return
    }

    // Clear image extensions are trusted. Extensionless / page links: load as image,
    // else scrape Open Graph and prefer re-hosting that image to our media URL.
    const kind = classifyPastedMediaUrl(next)
    if (allowed.image && kind === 'unknown') {
      setCheckingUrl(true)
      try {
        const resolved = await resolvePastedFeatureImage(next, { profileId, attachmentType })
        if (!resolved?.imageUrl) {
          setError(
            attachmentType === 'About Me Featured'
              ? 'No image found for that link. Paste a direct image file URL, or use Photo gallery link for a gallery page.'
              : 'No image found for that link. Paste a direct image file URL, or a page that has an Open Graph image.'
          )
          return
        }
        setError(null)
        clearLocalPreview()
        onChange({
          url: resolved.imageUrl,
          fileName: resolved.imageUrl.split('/').pop()?.split('?')[0] || 'remote-file',
          mimeType: 'image/*',
        })
        setUrlDraft('')
        return
      } catch {
        setError('Could not read that link. Check the URL and try again.')
        return
      } finally {
        setCheckingUrl(false)
      }
    }

    setError(null)
    clearLocalPreview()
    onChange({
      url: next,
      fileName: next.split('/').pop()?.split('?')[0] || 'remote-file',
    })
    setUrlDraft('')
  }

  const PreviewIcon = kind === 'video' ? FileVideo : kind === 'audio' ? FileAudio : kind === 'pdf' ? FileText : FileIcon

  return (
    <div className={cn('group flex flex-col space-y-2', className)}>
      {label ? (
        <label
          htmlFor={inputId}
          className="flex items-center gap-2 pl-1 text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400"
        >
          <ImageIcon className={cn('h-3.5 w-3.5', styles.icon)} />
          {label}
        </label>
      ) : null}

      <div
        className={cn(
          'group/drop relative overflow-hidden rounded-2xl border border-dashed border-slate-200/80 bg-white shadow-sm transition-all dark:border-white/10 dark:bg-[#0b0f19]',
          styles.ring,
          styles.borderHover,
          isDragging && 'border-solid bg-slate-50 dark:bg-white/5',
          disabled && 'pointer-events-none opacity-60'
        )}
        onDragEnter={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={(e) => {
          e.preventDefault()
          setIsDragging(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setIsDragging(false)
          handleFiles(e.dataTransfer.files)
        }}
      >
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          className="hidden"
          accept={accept}
          disabled={disabled || uploading}
          onChange={(e) => {
            handleFiles(e.target.files)
            e.target.value = ''
          }}
        />

        {displayUrl ? (
          <div className="flex flex-col gap-3 p-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
              <div className="relative flex h-36 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 sm:h-28 sm:w-40 dark:border-white/10 dark:bg-white/5">
                {kind === 'image' ? (
                  <SkeletonImage
                    src={displayUrl}
                    alt={displayName || 'Upload preview'}
                    fill
                    mediaClassName="object-cover"
                    skeletonLabel="Loading preview"
                  />
                ) : kind === 'video' ? (
                  <SkeletonVideo
                    src={displayUrl}
                    fill
                    mediaClassName="object-cover"
                    controls
                    playsInline
                    skeletonLabel="Loading preview"
                  />
                ) : kind === 'embed' && embedUrl ? (
                  <iframe
                    src={embedUrl}
                    title={displayName || 'Video preview'}
                    className="absolute inset-0 h-full w-full"
                    allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                  />
                ) : kind === 'audio' ? (
                  <div className="flex w-full flex-col items-center gap-2 px-3">
                    <FileAudio className={cn('h-8 w-8', styles.icon)} />
                    <audio src={displayUrl} controls className="w-full" />
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 px-3 text-center">
                    <PreviewIcon className={cn('h-8 w-8', styles.icon)} />
                    <span className="line-clamp-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {displayName || 'File'}
                    </span>
                  </div>
                )}
                {uploading ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 px-3 backdrop-blur-[1px]">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                    <div className="w-full space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                        <div
                          className={cn('h-full rounded-full transition-[width] duration-150 ease-out', styles.bar)}
                          style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                        />
                      </div>
                      <p className="text-center text-[10px] font-bold tracking-wider text-white uppercase">
                        {Math.min(100, Math.max(0, progress))}%
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-slate-900 dark:text-white">
                    {displayName || 'Uploaded file'}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{displayUrl}</p>
                  {kind ? (
                    <p className="mt-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">{kind}</p>
                  ) : null}
                  {uploading ? (
                    <p className="mt-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {uploadLabel} {Math.min(100, Math.max(0, progress))}%
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    disabled={uploading || clearing}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-white/10 dark:bg-[#1e2333] dark:text-slate-200 dark:hover:bg-white/5"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={remove}
                    disabled={uploading || clearing}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-bold text-rose-600 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                  >
                    {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    {clearing ? 'Removing…' : 'Remove'}
                  </button>
                </div>
              </div>
            </div>

            {onMediaFrameChange && (kind === 'image' || kind === 'video') ? (
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/3">
                <AvatarMediaFramePreview
                  src={displayUrl}
                  kind={kind === 'video' ? 'video' : 'image'}
                  frame={mediaFrame}
                  layout="feature"
                  compact
                  onChange={onMediaFrameChange}
                  alt={label || 'Featured media'}
                />
              </div>
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex w-full flex-col items-center justify-center gap-2 px-5 py-8 text-center"
          >
            {uploading ? (
              <Loader2 className={cn('h-8 w-8 animate-spin', styles.icon)} />
            ) : (
              <Upload className={cn('h-8 w-8 transition-colors', styles.icon, styles.btn)} />
            )}
            <div className="w-full max-w-xs">
              <p className="text-[13px] font-bold text-slate-800 dark:text-slate-100">
                {uploading
                  ? `${uploadLabel} ${Math.min(100, Math.max(0, progress))}%`
                  : 'Drop a file here or click to browse'}
              </p>
              {uploading ? (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    className={cn('h-full rounded-full transition-[width] duration-150 ease-out', styles.bar)}
                    style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                  />
                </div>
              ) : (
                <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {hint ||
                    (videoOnly
                      ? 'Video files only • no size limit'
                      : 'Images, video, audio, PDF, and documents • no size limit')}
                </p>
              )}
            </div>
          </button>
        )}
      </div>

      {allowUrlPaste ? (
        <div className="flex gap-2">
          <input
            type="url"
            inputMode="url"
            value={urlDraft}
            onChange={(e) => {
              setUrlDraft(e.target.value)
              if (error) setError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void applyUrl()
              }
            }}
            aria-label={videoOnly ? 'Paste a video URL' : 'Paste a media URL'}
            placeholder={
              videoOnly
                ? 'Or paste a video URL (YouTube, Vimeo, .mp4)'
                : acceptsImages && !allowedKindsFromAccept(accept).video
                  ? 'Or paste an image URL or page link (Open Graph)'
                  : 'Or paste an image, video, or page link'
            }
            disabled={disabled || uploading || checkingUrl}
            className={cn(
              'w-full rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-[13px] font-medium text-slate-900 shadow-sm transition-all outline-none dark:border-white/10 dark:bg-[#0b0f19] dark:text-white',
              styles.inputFocus
            )}
          />
          <button
            type="button"
            onClick={() => void applyUrl()}
            disabled={disabled || uploading || checkingUrl || !urlDraft.trim()}
            className="shrink-0 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-[12px] font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
          >
            {checkingUrl ? 'Reading…' : 'Use URL'}
          </button>
          {urlDraft ? (
            <button
              type="button"
              onClick={() => setUrlDraft('')}
              className="shrink-0 rounded-2xl border border-slate-200 px-3 text-slate-500 dark:border-white/10"
              aria-label="Clear URL"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      ) : null}

      {recordable ? (
        <div
          data-testid="media-record-controls"
          className={cn('gap-2', audioRecording ? 'flex flex-col' : 'grid grid-cols-1 sm:grid-cols-2')}
        >
          {acceptAllowsAudio(accept) ? (
            <CrmAudioRecorder
              disabled={disabled || uploading || videoRecorderOpen}
              busy={uploading}
              onRecordingChange={setAudioRecording}
              onRecorded={applyUpload}
              startLabel="Record audio"
              accent={accent === 'rose' ? 'rose' : 'indigo'}
            />
          ) : null}
          {!audioRecording ? (
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => setVideoRecorderOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            >
              <Video className="h-4 w-4" />
              Record video
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="pl-1 text-[12px] font-medium text-rose-600 dark:text-rose-400">{error}</p> : null}

      {recordable ? (
        <CrmVideoRecorderModal
          open={videoRecorderOpen}
          onClose={() => setVideoRecorderOpen(false)}
          onRecorded={applyUpload}
          uploading={uploading}
        />
      ) : null}
    </div>
  )
}

export { formatBytes as formatMediaBytes, DEFAULT_ACCEPT as MEDIA_FILE_UPLOADER_ACCEPT }
