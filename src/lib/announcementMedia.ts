export type AnnouncementMediaKind = 'audio' | 'video' | 'gif'

export type AnnouncementMedia = {
  url: string
  kind: AnnouncementMediaKind
}

export function announcementMediaKindFromFile(file: { name?: string; type?: string } | null | undefined, url?: string) {
  const mime = file?.type?.toLowerCase() || ''
  const name = `${file?.name || ''} ${url || ''}`.toLowerCase()
  if (mime === 'image/gif' || name.includes('.gif')) return 'gif' as const
  if (mime.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|oga)(\?|$)/.test(name)) return 'audio' as const
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)(\?|$)/.test(name)) return 'video' as const
  return null
}

export function readAnnouncementMedia(meta?: Record<string, string> | null): AnnouncementMedia | null {
  const url = meta?.mediaUrl?.trim() || ''
  const kind = meta?.mediaKind
  if (!url || (kind !== 'audio' && kind !== 'video' && kind !== 'gif')) return null
  return { url, kind }
}
