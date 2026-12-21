'use client'

import { MY_INFO_POPUP_FIELD, MY_INFO_POPUP_ROWS_FIELD, myInfoPopupStyle } from '@/lib/vcardDisplaySettings'
import { useDocumentThemeMode } from '@/profile-app/components/CardThemeStyles'
import { ProfileModalShell } from '@/profile-app/components/ProfileModalShell'
import { useProfileDisplay } from '@/profile-app/lib/profileDisplayContext'
import { buildFullContactItems, resolveGlobalProfession } from '@/profile-app/lib/profileHomeData'
import { Info, X } from 'lucide-react'
import { useMemo } from 'react'

type InfoModalProps = {
  isOpen: boolean
  onClose: () => void
  theme?: string
}

/** Shared "My Info" contact popup — theme tokens for title, pin, description, icons. */
export function InfoModal({ isOpen, onClose }: InfoModalProps) {
  const { personal, isVisible, field, extraFields } = useProfileDisplay()
  const themeMode = useDocumentThemeMode('dark')
  // Owner's My Info popup colors (Card Settings → My Info), per light/dark mode.
  const popupStyle = useMemo(
    () => myInfoPopupStyle(field(MY_INFO_POPUP_FIELD), field(MY_INFO_POPUP_ROWS_FIELD), themeMode),
    [field, themeMode]
  )

  const items = useMemo(
    () => buildFullContactItems(personal, isVisible, field, extraFields),
    [personal, isVisible, field, extraFields]
  )

  const name = (isVisible('MyInfo section Name') && personal.fullName?.trim()) || 'Contact Info'
  const title =
    resolveGlobalProfession(personal, isVisible) || (isVisible('MyInfo Company') && personal.company?.trim()) || ''

  return (
    <ProfileModalShell
      isOpen={isOpen}
      onClose={onClose}
      panelClassName="max-w-[400px] sm:max-w-[400px]"
      panelStyle={popupStyle}
    >
      <div className="vbiz-modal-header vbiz-my-info-header flex items-center justify-between border-b p-6 pb-4">
        <div className="flex items-center gap-2">
          <div className="vbiz-modal-icon-chip rounded-xl p-2">
            <Info size={18} />
          </div>
          <div>
            {/* Title → primary; subtitle → accent (matches label/value pairing below). */}
            <h3 className="vbiz-modal-heading notranslate text-lg font-bold tracking-tight">{name}</h3>
            {title ? (
              <p className="vbiz-my-info-value notranslate text-xs font-semibold tracking-wide uppercase opacity-90">
                {title}
              </p>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="vbiz-modal-close rounded-full border p-1.5 transition-all"
          aria-label="Close modal"
        >
          <X size={16} />
        </button>
      </div>

      <div className="no-scrollbar max-h-[70vh] space-y-3.5 overflow-y-auto p-6">
        {items.length === 0 ? (
          <p className="vbiz-description py-6 text-center text-sm">No contact details available.</p>
        ) : (
          items.map((item, idx) => {
            const Icon = item.icon
            const blockContent = (
              <div className="vbiz-modal-row vbiz-my-info-row flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all">
                <div className="vbiz-pill-icon vbiz-my-info-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border">
                  <Icon size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  {/* Label → primary; value → accent (tokens already switch light/dark). */}
                  <p className="vbiz-my-info-label mb-0.5 text-[10px] font-bold tracking-wider uppercase">
                    {item.label}
                  </p>
                  <p className="vbiz-my-info-value truncate text-sm font-semibold">{item.value}</p>
                </div>
              </div>
            )

            if (item.href) {
              const openInNewTab = item.href.startsWith('https://')
              return (
                <a
                  key={idx}
                  href={item.href}
                  {...(openInNewTab ? { target: '_blank' as const, rel: 'noopener noreferrer' } : {})}
                  className="block"
                >
                  {blockContent}
                </a>
              )
            }

            return <div key={idx}>{blockContent}</div>
          })
        )}
      </div>
    </ProfileModalShell>
  )
}
