'use client'

import type { AnnouncementMediaItem, AnnouncementMediaKind } from '@/lib/announcementMedia'
import { cn } from '@/utils/cn'
import { X } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  open: boolean
  title?: string
  body?: string
  url: string
  kind: AnnouncementMediaKind
  /** Every file of the announcement; defaults to the single url/kind. */
  items?: AnnouncementMediaItem[]
  onClose: () => void
}

function MediaBlock({ item, autoPlay }: { item: AnnouncementMediaItem; autoPlay: boolean }) {
  return (
    <div
      className={cn('overflow-hidden rounded-2xl bg-black', item.kind === 'audio' && 'bg-slate-900 px-4 py-8')}
      data-testid={`announcement-media-${item.kind}`}
    >
      {item.kind === 'gif' ? (
        // GIFs must stay animated, and the file URL is an uploaded asset host.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.url} alt="" className="mx-auto max-h-[60dvh] w-full object-contain" />
      ) : item.kind === 'audio' ? (
        <audio src={item.url} controls autoPlay={autoPlay} className="w-full" />
      ) : (
        <video src={item.url} controls autoPlay={autoPlay} playsInline className="max-h-[60dvh] w-full bg-black" />
      )}
    </div>
  )
}

/** Full-screen block with the announcement media centered. Closing returns to the banner. */
export function AnnouncementMediaOverlay({ open, title, body, url, kind, items, onClose }: Props) {
  const media = items?.length ? items : [{ url, kind }]
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="presentation"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close announcement"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title?.trim() || 'Announcement'}
        className="relative z-10 flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-slate-950"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            {title?.trim() ? (
              <p className="text-[10px] font-black tracking-[0.18em] text-slate-500 uppercase">{title}</p>
            ) : (
              <p className="text-[10px] font-black tracking-[0.18em] text-slate-500 uppercase">Announcement</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Close announcement"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="space-y-3">
            {media.map((item, index) => (
              // Only the first file starts by itself; two players at once would talk over each other.
              <MediaBlock key={`${item.url}-${index}`} item={item} autoPlay={index === 0} />
            ))}
          </div>
          {body?.trim() ? (
            <p className="mt-4 text-sm leading-relaxed font-semibold whitespace-pre-wrap text-slate-800 dark:text-slate-100">
              {body}
            </p>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  )
}
