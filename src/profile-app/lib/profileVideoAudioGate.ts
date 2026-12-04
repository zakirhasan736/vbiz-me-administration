import { requestBackgroundMusicAudible } from '@/profile-app/lib/backgroundMusicPlayback'

/**
 * Homepage profile video holds background music until that video finishes.
 * A still profile photo does not hold it, so music can start when the homepage opens.
 */
let gateSrc: string | null = null
let finished = false
const listeners = new Set<() => void>()

export function rememberProfileVideoGate(src: string | null): void {
  const next = src?.trim() || null
  if (gateSrc === next) return
  gateSrc = next
  finished = false
}

export function profileVideoBlocksBackgroundAudio(): boolean {
  return Boolean(gateSrc) && !finished
}

export function subscribeProfileVideoFinished(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getProfileVideoFinished(): boolean {
  return finished
}

function publishFinished(next: boolean): void {
  if (finished === next) return
  finished = next
  listeners.forEach((listener) => listener())
}

/** A replay after the clip already finished holds music again until it ends. */
export function markOwnerProfileVideoPlaying(): void {
  if (!gateSrc || !finished) return
  publishFinished(false)
}

export function markOwnerProfileVideoFinished(): void {
  if (!gateSrc || finished) return
  publishFinished(true)
  requestBackgroundMusicAudible()
}
