export type RecordedMediaKind = 'audio' | 'video'

// MP4 (H.264/AAC) first: it plays everywhere, including iPhone texts and Safari. WebM recordings
// (Chrome's old default) would not open on many phones. Browsers without MP4 recording fall back.
const AUDIO_MIME_CANDIDATES = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg',
] as const
const VIDEO_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
] as const

export function pickAudioRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  return AUDIO_MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) || ''
}

export function pickVideoRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  return VIDEO_MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) || ''
}

function extensionForMime(mimeType: string, kind: RecordedMediaKind): string {
  const lower = mimeType.toLowerCase()
  if (kind === 'audio') {
    if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'm4a'
    if (lower.includes('ogg')) return 'ogg'
    return 'webm'
  }
  if (lower.includes('mp4')) return 'mp4'
  return 'webm'
}

export function blobToRecordedFile(blob: Blob, kind: RecordedMediaKind, prefix = 'wish'): File {
  const mimeType = blob.type || (kind === 'audio' ? 'audio/webm' : 'video/webm')
  const ext = extensionForMime(mimeType, kind)
  return new File([blob], `${prefix}-${kind}-${Date.now()}.${ext}`, {
    type: mimeType.split(';')[0].trim() || (kind === 'audio' ? 'audio/webm' : 'video/webm'),
  })
}

export function formatRecordingElapsed(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export const AUDIO_RECORD_MAX_SECONDS = 10 * 60
export const VIDEO_RECORD_MAX_SECONDS = 2 * 60
