export type AnnouncementMediaKind = 'audio' | 'video' | 'gif'

export type AnnouncementMediaItem = {
  url: string
  kind: AnnouncementMediaKind
  name?: string
}

export type AnnouncementMedia = {
  /** First file (older cards and the iPhone app read only this one). */
  url: string
  kind: AnnouncementMediaKind
  /** Every file of the announcement, in order. */
  items: AnnouncementMediaItem[]
}

/** Most files one announcement can carry. */
export const MAX_ANNOUNCEMENT_MEDIA = 6

export function announcementMediaKindFromFile(file: { name?: string; type?: string } | null | undefined, url?: string) {
  const mime = file?.type?.toLowerCase() || ''
  const name = `${file?.name || ''} ${url || ''}`.toLowerCase()
  if (mime === 'image/gif' || name.includes('.gif')) return 'gif' as const
  if (mime.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|oga)(\?|$)/.test(name)) return 'audio' as const
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)(\?|$)/.test(name)) return 'video' as const
  return null
}

const isKind = (kind: unknown): kind is AnnouncementMediaKind => kind === 'audio' || kind === 'video' || kind === 'gif'
const isHttpUrl = (url: unknown): url is string => typeof url === 'string' && /^https?:\/\//i.test(url.trim())

/** All media of an announcement: `mediaList` (JSON) when present, else the single `mediaUrl`. */
export function readAnnouncementMediaList(meta?: Record<string, string> | null): AnnouncementMediaItem[] {
  const items: AnnouncementMediaItem[] = []
  const raw = meta?.mediaList
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          const row = entry as Partial<AnnouncementMediaItem> | null
          if (row && isHttpUrl(row.url) && isKind(row.kind)) {
            items.push({ url: row.url.trim(), kind: row.kind, ...(row.name ? { name: String(row.name) } : {}) })
          }
        }
      }
    } catch {
      // fall back to the single file below
    }
  }
  if (!items.length) {
    const url = meta?.mediaUrl?.trim() || ''
    if (url && isKind(meta?.mediaKind)) items.push({ url, kind: meta.mediaKind })
  }
  return items.slice(0, MAX_ANNOUNCEMENT_MEDIA)
}

export function readAnnouncementMedia(meta?: Record<string, string> | null): AnnouncementMedia | null {
  const items = readAnnouncementMediaList(meta)
  const first = items[0]
  return first ? { url: first.url, kind: first.kind, items } : null
}

/** Meta keys for a list of files; mediaUrl/mediaKind keep the first file for older readers. */
export function announcementMediaMeta(items: AnnouncementMediaItem[]): Record<string, string> {
  const list = items.filter((item) => isHttpUrl(item.url) && isKind(item.kind)).slice(0, MAX_ANNOUNCEMENT_MEDIA)
  const first = list[0]
  if (!first) return {}
  return { mediaUrl: first.url, mediaKind: first.kind, mediaList: JSON.stringify(list) }
}
