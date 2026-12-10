'use client'

import type { AnnouncementMediaKind } from '@/lib/announcementMedia'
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
  onClose: () => void
}

/** Full-screen block with the announcement media centered. Closing returns to the banner. */
export function AnnouncementMediaOverlay({ open, title, body, url, kind, onClose }: Props) {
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
          <div className={cn('overflow-hidden rounded-2xl bg-black', kind === 'audio' && 'bg-slate-900 px-4 py-8')}>
            {kind === 'gif' ? (
              // GIFs must stay animated, and the file URL is an uploaded asset host.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt="" className="mx-auto max-h-[60dvh] w-full object-contain" />
            ) : kind === 'audio' ? (
              <audio src={url} controls autoPlay className="w-full" />
            ) : (
              <video src={url} controls autoPlay playsInline className="max-h-[60dvh] w-full bg-black" />
            )}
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
