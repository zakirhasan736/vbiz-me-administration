/** Fired in the intro skip / end turn so background music can start with sound. */
export const BACKGROUND_MUSIC_AUDIBLE_EVENT = 'vbiz-bg-music-audible'

export function requestBackgroundMusicAudible(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(BACKGROUND_MUSIC_AUDIBLE_EVENT))
}
