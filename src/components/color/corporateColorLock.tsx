'use client'

import { Lock, Palette } from 'lucide-react'
import { createContext, useContext, type ReactNode } from 'react'

/**
 * Corporate colors: on a corporate team member card every color comes from the corporate owner
 * card, so color controls are locked (for everyone, admins included). The server enforces it too.
 */
const CorporateColorLockContext = createContext(false)

export const CORPORATE_COLOR_LOCK_MESSAGE =
  'Colors come from your corporate owner card. Only the owner card can change them.'

export function CorporateColorLockProvider({ locked, children }: { locked: boolean; children: ReactNode }) {
  return <CorporateColorLockContext.Provider value={locked}>{children}</CorporateColorLockContext.Provider>
}

export function useCorporateColorLock(): boolean {
  return useContext(CorporateColorLockContext)
}

/** Disables every control inside (buttons, inputs, selects) when colors are locked. */
export function ColorLockFieldset({ children, className }: { children: ReactNode; className?: string }) {
  const locked = useCorporateColorLock()
  if (!locked) return <>{children}</>
  return (
    <fieldset
      disabled
      aria-disabled="true"
      title={CORPORATE_COLOR_LOCK_MESSAGE}
      data-testid="corporate-color-locked"
      className={`min-w-0 cursor-not-allowed opacity-60 ${className ?? ''}`}
    >
      {children}
    </fieldset>
  )
}

/** Top-of-settings note: locked on member cards, "applies to your team" on the owner card. */
export function CorporateColorNotice({ owner }: { owner: boolean }) {
  const locked = useCorporateColorLock()
  if (!locked && !owner) return null
  return (
    <div
      data-testid={locked ? 'corporate-color-notice-member' : 'corporate-color-notice-owner'}
      className={
        locked
          ? 'flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100'
          : 'flex items-start gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-semibold text-sky-900 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-100'
      }
    >
      {locked ? <Lock className="mt-0.5 h-4 w-4 shrink-0" /> : <Palette className="mt-0.5 h-4 w-4 shrink-0" />}
      <span>
        {locked
          ? `${CORPORATE_COLOR_LOCK_MESSAGE} You can still change your own info, photo, links, visibility and background image or video.`
          : 'Colors you change on this card apply to all your corporate team cards automatically.'}
      </span>
    </div>
  )
}
