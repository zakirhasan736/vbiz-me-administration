'use client'

import { MediaFileUploader } from '@/components/media/MediaFileUploader'
import {
  announcementMediaKindFromFile,
  MAX_ANNOUNCEMENT_MEDIA,
  type AnnouncementMediaItem,
} from '@/lib/announcementMedia'
import { FileAudio, FileVideo, Image as ImageIcon, Trash2 } from 'lucide-react'
import { useState } from 'react'

type Props = {
  items: AnnouncementMediaItem[]
  onChange: (next: AnnouncementMediaItem[]) => void
  disabled?: boolean
  profileId?: string | null
}

const KIND_LABEL = { gif: 'GIF', video: 'Video', audio: 'Audio' } as const

/**
 * Several files on one announcement: upload GIF/video/audio or record video/audio (with sound),
 * in any mix. Each new file is added below the others; the popup shows them in this order.
 */
export function AnnouncementMediaListEditor({ items, onChange, disabled = false, profileId }: Props) {
  const [error, setError] = useState<string | null>(null)
  // Remount the uploader after each file so it is empty and ready for the next one.
  const [uploaderKey, setUploaderKey] = useState(0)
  const full = items.length >= MAX_ANNOUNCEMENT_MEDIA

  return (
    <div className="space-y-2" data-testid="announcement-media-list">
      {items.length ? (
        <ul className="space-y-2">
          {items.map((item, index) => {
            const Icon = item.kind === 'audio' ? FileAudio : item.kind === 'video' ? FileVideo : ImageIcon
            return (
              <li
                key={`${item.url}-${index}`}
                className="rounded-xl border border-slate-200/80 bg-slate-50 p-2 dark:border-white/10 dark:bg-white/5"
              >
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0 text-indigo-500" />
                  <p className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {KIND_LABEL[item.kind]} · {item.name || item.url.split('/').pop()?.split('?')[0]}
                  </p>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(items.filter((_, i) => i !== index))}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-rose-600 disabled:opacity-50 dark:hover:bg-white/10"
                    aria-label={`Remove ${KIND_LABEL[item.kind]}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {/* Play it back with sound before sending. */}
                {item.kind === 'audio' ? (
                  <audio src={item.url} controls preload="metadata" className="mt-2 w-full" />
                ) : item.kind === 'video' ? (
                  <video
                    src={item.url}
                    controls
                    playsInline
                    preload="metadata"
                    className="mt-2 max-h-48 w-full rounded-lg bg-black"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- uploaded GIF must stay animated
                  <img src={item.url} alt="" className="mt-2 max-h-48 rounded-lg object-contain" />
                )}
              </li>
            )
          })}
        </ul>
      ) : null}

      {full ? (
        <p className="text-[11px] font-medium text-slate-500">
          {MAX_ANNOUNCEMENT_MEDIA} files is the most one announcement can carry. Remove one to add another.
        </p>
      ) : (
        <MediaFileUploader
          key={uploaderKey}
          value={null}
          accept="image/gif,video/*,audio/*"
          recordable
          disabled={disabled}
          profileId={profileId}
          label={
            items.length
              ? 'Add another GIF, video or audio, or record one'
              : 'Add a GIF, video or audio file, or record one'
          }
          hint="Optional. Add as many as you need (up to 6). Recordings keep their sound. Cards and the back office show them in a full-screen popup."
          onChange={(next) => {
            if (!next?.url) return
            const kind = announcementMediaKindFromFile({ name: next.fileName, type: next.mimeType }, next.url)
            if (!kind) {
              setError('Only GIF, video or audio files can be added to an announcement.')
              return
            }
            setError(null)
            onChange([...items, { url: next.url, kind, name: next.fileName }])
            setUploaderKey((key) => key + 1)
          }}
        />
      )}
      {error ? <p className="text-[11px] font-medium text-rose-600">{error}</p> : null}
    </div>
  )
}
