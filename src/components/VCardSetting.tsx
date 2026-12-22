'use client'

import { CanvaConnectRow } from '@/components/canva'
import { CardAvatarThumb, isAvatarVideoSrc } from '@/components/CardAvatarThumb'
import {
  ColorLockFieldset,
  CORPORATE_COLOR_LOCK_MESSAGE,
  CorporateColorLockProvider,
  CorporateColorNotice,
  useCorporateColorLock,
} from '@/components/color/corporateColorLock'
import { MediaSourceActions } from '@/components/MediaSourceActions'
import { Button, Modal, Switch } from '@/components/ui'
import { CardChangeHistoryPanel } from '@/components/vcard/CardChangeHistoryPanel'
import { useCreateAgentUi } from '@/components/vcard/create-agent/CreateAgentUiProvider'
import { ColorSwatchInput, useLiveCssColor } from '@/components/vcard/HexColorControl'
import { SlugAvailabilityField } from '@/components/vcard/SlugAvailabilityField'
import {
  AboutScreenStylePanel,
  BannerStylePanel,
  ContentCardStylePanel,
  FaqItemStylePanel,
  ReviewCardStylePanel,
  ThemeBrandColorsPanel,
  TopNavBarStylePanel,
} from '@/components/vcard/ThemeSmartColorPanels'
import { VCardMediaField } from '@/components/vcard/VCardMediaField'
import { VCardTemplateDesignPanel } from '@/components/VCardTemplateDesignPanel'
import { useDashboardTour } from '@/context/DashboardTourContext'
import { useAppSelector } from '@/hooks/redux'
import { useOwnerMode } from '@/hooks/useOwnerMode'
import { usePackageAccess } from '@/hooks/usePackageAccess'
import { cardAgentJson } from '@/lib/ai/cardAgentClient'
import {
  AI_ASSISTANCE_ADDON_PRICE_USD,
  AI_ASSISTANCE_LOCKED_TITLE,
  aiAssistanceLockedMessage,
  isAiAssistanceEnabled,
} from '@/lib/aiAssistance'
import {
  deleteAssistantKnowledge,
  extractAssistantKnowledge,
  getAssistantConfig,
  getAssistantKnowledge,
  patchAssistantConfig,
  type AssistantKnowledgeItem,
} from '@/lib/assistantApi'
import { isCorporateMemberEditorCard } from '@/lib/corporateCardDuplicate'
import { pushEditorPath } from '@/lib/editorShallowRoute'
import { isVideoFile, MediaUploadError, uploadMediaWithProgress } from '@/lib/media/uploadMediaWithProgress'
import {
  MAX_OWNER_SEO_KEYWORDS,
  MAX_SEO_DESCRIPTION_LENGTH,
  MAX_SEO_TITLE_LENGTH,
  normalizeCardSeo,
  normalizeSeoKeywords,
  ownerSeoKeywords,
} from '@/lib/seo/cardSeo'
import { getStaticProfileTheme } from '@/lib/staticProfileThemes'
import { getDefaultThemeConfig } from '@/lib/theme/cardThemeContract'
import { buildPreviewMatchedThemeConfig, resolveCardThemeConfig } from '@/lib/theme/resolveCardTheme'
import {
  IMAGE_OVERLAY_PREFS_VERSION,
  inferMediaWallpaperStyle,
  patchThemeConfigWallpaper,
  PREMADE_GRADIENTS,
  resolveWallpaperConfig,
  wallpaperImageOverlayEnabled,
  wallpaperNeedsMedia,
  wallpaperSupportsImageOverlay,
  type WallpaperPatternId,
  type WallpaperStyleId,
} from '@/lib/theme/wallpaper'
import { notify } from '@/lib/toast/toast'
import { useVCardDisplayEditor } from '@/lib/useVCardDisplayEditor'
import { useVCard } from '@/lib/VCardContext'
import { appearanceFromDesignSettings } from '@/lib/vcardDesignDefaults'
import {
  buildModeColorPatch,
  fieldHasColorOverrides,
  fieldThemeDefaultsFromThemeConfig,
  GENERAL_SETTINGS_FIELDS,
  getDisplaySettingsFromVCard,
  getFieldModePickerValues,
  HOME_PAGE_COLOR_FIELDS,
  HOME_PAGE_FIELDS,
  HOME_PAGE_URL_FIELDS,
  homePageIdentityDefaultsFromThemeConfig,
  ICON_FIELDS,
  isPrimaryBgDisplayField,
  isSecondaryBgDisplayField,
  MY_INFO_ACTION_FIELDS,
  MY_INFO_FIELDS,
  MY_INFO_POPUP_FIELD,
  MY_INFO_POPUP_ROWS_FIELD,
  NAV_BAR_FIELDS,
  NOTES_POPUP_FIELDS,
  patchDisplayField,
  setCategoryEnableAll,
  setCategoryResetColors,
  SOCIAL_LINK_FIELDS,
} from '@/lib/vcardDisplaySettings'
import {
  buildEditorSettingsPath,
  buildIntegrationSettingsPath,
  type EditorBasePath,
  type SettingsTabId,
} from '@/lib/vcardEditorRoutes'
import { useAuth } from '@/providers/AuthProvider'
import { isLocalTempId, useCreateAiAssistanceCheckoutMutation } from '@/redux/features/profiles/profiles.api'
import type { VCardAppearance } from '@/types/vcard'
import type { DisplayFieldConfig, DisplayFieldModeColors, VCardDisplaySettings } from '@/types/vcardDisplaySettings'
import { cn } from '@/utils/cn'
import {
  BookOpen,
  Bot,
  CheckCircle2,
  CircleHelp,
  Compass,
  Crown,
  FileText,
  Globe,
  History,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Link2,
  Loader2,
  Menu,
  MessageSquareQuote,
  Phone,
  Plug,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  StickyNote,
  Upload,
  X,
  Zap,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import React, { useCallback, useEffect, useRef, useState } from 'react'

const FIELD_PROFILE_IMAGE = 'Profile Image/Video'
const FIELD_BACKGROUND_MEDIA = 'Background Video/Image'

const settingTabs = [
  { id: 'general', label: 'General Settings', icon: Settings2 },
  { id: 'social', label: 'Social and general Links', icon: Link2 },
  { id: 'home', label: 'Home Page Settings', icon: Home },
  { id: 'integration', label: 'Integration', icon: Plug },
  { id: 'template', label: 'Template Settings', icon: LayoutTemplate },
  { id: 'content-cards', label: 'Content Cards', icon: Layers },
  { id: 'about-style', label: 'About Tabs Settings', icon: BookOpen },
  { id: 'reviews-style', label: 'Reviews', icon: MessageSquareQuote },
  { id: 'faq-style', label: 'FAQ', icon: CircleHelp },
  { id: 'my-info-buttons', label: 'My Info Buttons', icon: Phone },
  { id: 'notes-popup', label: 'Notes Popup', icon: StickyNote },
  { id: 'seo', label: 'SEO', icon: Search },
  { id: 'history', label: 'History', icon: History },
]

const cardInputClasses =
  'w-full rounded-[.875rem] border border-slate-200 bg-slate-50 px-4 py-3.5 text-[.8125rem] font-medium text-slate-900 shadow-sm outline-none transition-all focus:border-primary-500 focus:ring-1 focus:ring-primary-500 dark:border-white/10 dark:bg-slate-800 dark:text-white'

const TABS_WITHOUT_ENABLE_ALL = new Set([
  'template',
  'content-cards',
  'about-style',
  'reviews-style',
  'faq-style',
  'notes-popup',
  'seo',
  'integration',
  'ai-assistance',
  'history',
])
/** Tabs with color controls: show the corporate colors note at the top. */
const COLOR_NOTICE_TABS = new Set([
  'info',
  'social',
  'icons',
  'general',
  'home',
  'template',
  'content-cards',
  'about-style',
  'reviews-style',
  'faq-style',
  'my-info-buttons',
  'notes-popup',
])

const FIELD_CARD_TABS = new Set(['info', 'social', 'icons', 'general', 'home', 'my-info-buttons'])

const settingTabTourIds: Record<string, string> = {
  home: 'tour-card-home-tab',
  template: 'tour-card-template-tab',
}

const settingContentTourIds: Record<string, string> = {
  home: 'tour-card-home-content',
}

const CATEGORY_FIELDS: Record<string, readonly string[]> = {
  info: MY_INFO_FIELDS,
  social: SOCIAL_LINK_FIELDS,
  icons: ICON_FIELDS,
  general: GENERAL_SETTINGS_FIELDS,
  'my-info-buttons': MY_INFO_ACTION_FIELDS,
  home: HOME_PAGE_FIELDS,
}

function SettingSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 mb-8 flex flex-col gap-3">
      <h3 className="text-[.875rem] font-bold text-slate-900 dark:text-white">{title}</h3>
      {children}
    </div>
  )
}

function OptionCard({
  label,
  selected,
  onClick,
  children,
  disabled = false,
}: {
  label: string
  selected: boolean
  onClick: () => void
  children: React.ReactNode
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'relative flex flex-col items-center justify-center rounded-2xl border p-3 transition-all duration-200',
        selected
          ? 'border-primary-600 bg-primary-600/5 dark:bg-primary-500/15 dark:text-primary-400 dark:border-primary-500/30 shadow-sm'
          : 'hover:border-primary-500/50 border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-800 dark:hover:bg-white/5',
        disabled && !selected && 'cursor-not-allowed opacity-50 hover:border-slate-200 hover:bg-slate-50'
      )}
    >
      <div className="mb-2 flex h-12 w-full items-center justify-center">{children}</div>
      <span
        className={cn(
          'text-[.75rem] font-semibold transition-colors',
          selected ? 'dark:text-primary-400 text-slate-900' : 'text-slate-500 dark:text-slate-400'
        )}
      >
        {label}
      </span>
    </button>
  )
}

function ColorPicker({
  label,
  value,
  onChange,
  defaultValue,
}: {
  label: string
  value?: string
  onChange?: (val: string) => void
  defaultValue?: string
}) {
  const live = useLiveCssColor(value ?? defaultValue ?? '#000000', onChange)
  const swatchFill = live.swatch || live.text || value || defaultValue || '#000000'

  return (
    <div
      className="hover:border-primary-500/50 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition-colors dark:border-white/10 dark:bg-[#070a13]"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) live.onBlur()
      }}
    >
      <span className="text-[.8125rem] font-semibold text-slate-900 dark:text-white">{label}</span>
      <div className="flex items-center gap-3">
        <input
          type="text"
          aria-label={`${label} hex`}
          value={live.text}
          onChange={(e) => live.onTextChange(e.target.value)}
          onPaste={live.onPaste}
          spellCheck={false}
          className="focus:text-primary-600 dark:focus:text-primary-400 w-24 bg-transparent text-right font-mono text-[.75rem] font-medium text-slate-500 uppercase outline-none dark:text-slate-400"
        />
        <span
          className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full border border-slate-200 shadow-inner dark:border-white/15"
          style={{ backgroundColor: swatchFill }}
          title={swatchFill}
        >
          <ColorSwatchInput label={label} swatch={live.swatch} onChange={live.onPicker} overlay />
        </span>
      </div>
    </div>
  )
}

function Toggle({
  isPro = false,
  checked,
  onChange,
}: {
  isPro?: boolean
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex shrink-0 items-center gap-3">
      {isPro && (
        <div className="bg-primary-50 dark:bg-primary-500/10 border-primary-100 dark:border-primary-500/20 flex h-6 w-6 items-center justify-center rounded-full border shadow-sm">
          <Zap className="text-primary-600 fill-primary-600 dark:text-primary-400 dark:fill-primary-400 h-3.5 w-3.5" />
        </div>
      )}
      <Switch checked={checked} onCheckedChange={onChange} size="sm" />
    </div>
  )
}

function TemplateDesigner() {
  const canBgVideo = true
  const { vCardData, updateData, flushSave, cardId, isCreateMode, avatarImageUrl, updateMeta } = useVCard()
  const { getCustomValue, setCustomValue, patchField, display } = useVCardDisplayEditor()
  const accountDesign = useAppSelector((s) => s.designSettings)

  const cardAppearance: VCardAppearance = vCardData.appearance ?? appearanceFromDesignSettings(accountDesign)

  const patchAppearance = (patch: Partial<VCardAppearance>) => {
    // Pass the patch only — VCardContext merges onto the live draft so rapid Template
    // Settings clicks (style / corner / shadow) never drop the previous selection.
    updateData('appearance', patch)
  }

  const layoutStyle = cardAppearance.layoutStyle

  const profilePicUrl = getCustomValue(FIELD_PROFILE_IMAGE) || avatarImageUrl || ''
  const profileId = cardId && !isLocalTempId(cardId) ? cardId : undefined

  const profileImageInputRef = useRef<HTMLInputElement>(null)
  const profileUploadAbortRef = useRef<AbortController | null>(null)
  const [profileLocalPreview, setProfileLocalPreview] = useState<string | null>(null)
  const [profileLocalIsVideo, setProfileLocalIsVideo] = useState(false)
  const [profileUploading, setProfileUploading] = useState(false)
  const [profileUploadProgress, setProfileUploadProgress] = useState(0)
  const [profileUploadError, setProfileUploadError] = useState<string | null>(null)

  const profileDisplayUrl = profileLocalPreview || profilePicUrl

  const clearProfileLocalPreview = useCallback(() => {
    setProfileLocalPreview((prev) => {
      if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev)
      return null
    })
    setProfileLocalIsVideo(false)
  }, [])

  useEffect(() => {
    return () => {
      if (profileLocalPreview?.startsWith('blob:')) URL.revokeObjectURL(profileLocalPreview)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- revoke only on unmount
  }, [])

  const applyProfileImage = useCallback(
    (url: string | null) => {
      setCustomValue(FIELD_PROFILE_IMAGE, url || '')
      updateMeta({ avatarImageUrl: url || '' })
    },
    [setCustomValue, updateMeta]
  )

  const handleProfileImageUpload = useCallback(
    async (file: File) => {
      setProfileUploadError(null)

      profileUploadAbortRef.current?.abort()
      const controller = new AbortController()
      profileUploadAbortRef.current = controller

      clearProfileLocalPreview()
      const blobUrl = URL.createObjectURL(file)
      setProfileLocalPreview(blobUrl)
      setProfileLocalIsVideo(isVideoFile(file))
      setProfileUploading(true)
      setProfileUploadProgress(0)

      try {
        const result = await uploadMediaWithProgress({
          file,
          profileId: profileId || undefined,
          attachmentType: FIELD_PROFILE_IMAGE,
          signal: controller.signal,
          onProgress: setProfileUploadProgress,
        })
        clearProfileLocalPreview()
        applyProfileImage(result.url)
      } catch (err) {
        if (controller.signal.aborted) return
        const message =
          err instanceof MediaUploadError ? err.message : err instanceof Error ? err.message : 'Upload failed'
        setProfileUploadError(message)
      } finally {
        if (profileUploadAbortRef.current === controller) profileUploadAbortRef.current = null
        setProfileUploading(false)
      }
    },
    [applyProfileImage, clearProfileLocalPreview, profileId]
  )

  const handleRemoveProfileImage = () => {
    profileUploadAbortRef.current?.abort()
    profileUploadAbortRef.current = null
    setProfileUploading(false)
    setProfileUploadProgress(0)
    setProfileUploadError(null)
    clearProfileLocalPreview()
    if (profileImageInputRef.current) profileImageInputRef.current.value = ''
    applyProfileImage(null)
  }

  const openProfileImagePicker = () => {
    if (!profileUploading) profileImageInputRef.current?.click()
  }

  const bgMediaUrl = getCustomValue(FIELD_BACKGROUND_MEDIA)
  const wallpaper = resolveWallpaperConfig(vCardData.themeConfig, bgMediaUrl)
  const wallpaperStyle = wallpaper.style
  const templateId = cardAppearance.profileTemplate ?? 'v3'
  const liveThemeConfig = resolveCardThemeConfig(vCardData.themeConfig, templateId)
  const liveAccent =
    liveThemeConfig.colors[liveThemeConfig.colors.defaultMode === 'light' ? 'light' : 'dark'].accent ||
    vCardData.theme.accentColor ||
    '#eab308'

  const colorLocked = useCorporateColorLock()
  const patchWallpaper = useCallback(
    (patch: Parameters<typeof patchThemeConfigWallpaper>[1]) => {
      // Corporate team cards: only switching to their own background image/video is theirs.
      if (colorLocked) {
        const style = (patch as { style?: string }).style
        if (style !== 'image' && style !== 'video') {
          notify.info(CORPORATE_COLOR_LOCK_MESSAGE)
          return
        }
        patch = { style } as typeof patch
      }
      updateData('themeConfig', patchThemeConfigWallpaper(vCardData.themeConfig, patch, templateId))
    },
    [colorLocked, templateId, updateData, vCardData.themeConfig]
  )

  const setBackgroundMedia = useCallback(
    (url: string, options?: { clearFrame?: boolean }) => {
      patchField(FIELD_BACKGROUND_MEDIA, {
        customValue: url || '',
        ...(options?.clearFrame || !url ? { mediaFrame: undefined } : {}),
      })
      const trimmed = url.trim()
      if (!trimmed) return
      // Always sync wallpaper style to image/video so cover media actually renders
      // (fill/gradient/pattern styles ignore Background Video/Image URLs).
      const next = inferMediaWallpaperStyle(trimmed)
      updateData('themeConfig', patchThemeConfigWallpaper(vCardData.themeConfig, { style: next }, templateId))
    },
    [patchField, templateId, updateData, vCardData.themeConfig]
  )

  const mediaAccept =
    wallpaperStyle === 'image' || !canBgVideo ? 'image/*' : wallpaperStyle === 'video' ? 'video/*' : 'image/*,video/*'

  return (
    <div className="col-span-1 mx-auto flex w-full max-w-4xl flex-col pb-12 lg:col-span-2">
      <div className="flex flex-col">
        {/* Profile image / video */}
        <SettingSection title="Profile image / video">
          <div className="flex w-full min-w-0 flex-col items-start gap-5 rounded-[20px] border border-slate-200/50 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:gap-6 sm:rounded-3xl sm:p-6 dark:border-white/5 dark:bg-white/2">
            <input
              ref={profileImageInputRef}
              type="file"
              className="hidden"
              accept="image/*,video/*"
              disabled={profileUploading}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void handleProfileImageUpload(file)
              }}
            />
            <button
              type="button"
              onClick={openProfileImagePicker}
              disabled={profileUploading}
              className="group relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[#0b0f19]"
            >
              <CardAvatarThumb
                src={profileDisplayUrl || null}
                name={vCardData.personal?.fullName}
                size={96}
                forceVideo={Boolean(profileLocalPreview && profileLocalIsVideo)}
                className="h-24 w-24 rounded-3xl border-0 text-2xl shadow-none"
              />
              <div className="absolute inset-0 flex cursor-pointer items-center justify-center bg-slate-900/40 opacity-0 backdrop-blur-[2px] transition-opacity group-hover:opacity-100">
                <span className="text-[11px] font-bold tracking-wider text-white uppercase">Change</span>
              </div>
            </button>
            <div className="w-full min-w-0 sm:flex-1">
              <h4 className="mb-1 text-lg leading-tight font-black tracking-tight text-slate-900 sm:text-[20px] dark:text-white">
                Profile photo / video
              </h4>
              <p className="mb-4 text-[13px] font-medium text-slate-500 sm:text-[14px] dark:text-slate-400">
                Upload an image or short looping video • shows on your public card and card lists
                {profileDisplayUrl && (profileLocalIsVideo || isAvatarVideoSrc(profileDisplayUrl))
                  ? ' • video avatar active'
                  : ''}
              </p>
              <div className="flex flex-wrap gap-2 sm:gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-10 px-4 font-bold sm:px-5"
                  disabled={profileUploading}
                  onClick={openProfileImagePicker}
                >
                  {profileUploading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Uploading…
                    </>
                  ) : (
                    'Upload image or video'
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-10 px-4 font-bold text-slate-500 hover:bg-red-50 hover:text-red-600 sm:px-5 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                  disabled={profileUploading || !profilePicUrl}
                  onClick={handleRemoveProfileImage}
                >
                  Remove
                </Button>
              </div>
              <MediaSourceActions
                mode="both"
                compact
                className="mt-3"
                profileId={profileId}
                fieldKey={FIELD_PROFILE_IMAGE}
                attachmentType={FIELD_PROFILE_IMAGE}
                onSelect={(asset) => {
                  clearProfileLocalPreview()
                  applyProfileImage(asset.url)
                }}
              />
              {profileUploading ? (
                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    <span>Uploading…</span>
                    <span>{Math.min(100, Math.max(0, profileUploadProgress))}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="bg-primary-500 h-full rounded-full transition-[width] duration-150 ease-out"
                      style={{ width: `${Math.min(100, Math.max(0, profileUploadProgress))}%` }}
                    />
                  </div>
                </div>
              ) : null}
              {profileUploadError ? (
                <p className="mt-3 text-[12px] font-medium text-rose-600 dark:text-rose-400">{profileUploadError}</p>
              ) : null}
            </div>
          </div>
        </SettingSection>

        {/* Identity Section */}
        <SettingSection title="Identity & URL">
          <div className="space-y-4">
            <div className="bg-primary-50 dark:bg-primary-500/5 border-primary-100 dark:border-primary-500/20 rounded-2xl border p-5">
              <div className="mb-3 flex items-center gap-3">
                <Globe className="text-primary-600 dark:text-primary-400 h-4 w-4" />
                <span className="text-[.8125rem] font-semibold text-slate-900 dark:text-white">
                  Custom Profile Slug
                </span>
              </div>
              <SlugAvailabilityField
                value={vCardData.slug}
                onChange={(slug) => updateData('slug', slug)}
                excludeId={isCreateMode ? null : cardId}
                variant="settings"
                inputClassName="dark:text-primary-400 flex-1 bg-transparent text-[.8125rem] font-semibold text-slate-900 outline-none"
              />
            </div>
          </div>
        </SettingSection>
      </div>

      <VCardTemplateDesignPanel
        appearance={cardAppearance}
        onAppearanceChange={patchAppearance}
        fontFamily={vCardData.theme.fontFamily ?? 'inter'}
        onFontFamilyChange={(fontId) => updateData('theme.fontFamily', fontId)}
        brandColors={(() => {
          const themeConfig = resolveCardThemeConfig(vCardData.themeConfig, templateId)
          const mode = themeConfig.colors.defaultMode === 'light' ? 'light' : 'dark'
          const set = themeConfig.colors[mode]
          return { primary: set.primary, secondary: set.secondary, accent: set.accent }
        })()}
      />

      {layoutStyle === 'hero' && (
        <SettingSection title="Hero Background">
          <div className="flex flex-col gap-4">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/2 dark:hover:bg-white/5">
              <ImageIcon className="h-5 w-5 text-slate-400" />
              <span className="text-[.875rem] font-semibold text-slate-600 dark:text-slate-300">Upload Hero Image</span>
              <input type="file" className="hidden" accept="image/*" />
            </label>
            <input
              type="text"
              placeholder="Or Hero video URL"
              className="w-full rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:border-white/10 dark:bg-[#070a13] dark:text-white"
            />
          </div>
        </SettingSection>
      )}

      {/* Theme Colors — per-mode Primary / Secondary / Accent */}
      <SettingSection title="Theme Colors">
        <ColorLockFieldset>
          <ThemeBrandColorsPanel
            themeConfig={resolveCardThemeConfig(vCardData.themeConfig, templateId)}
            onThemeConfigChange={(next) => updateData('themeConfig', next)}
            onFlatThemePath={(path, value) => updateData(path, value)}
            onReset={() => {
              const template = cardAppearance.profileTemplate ?? 'v3'
              const defaults = getStaticProfileTheme(template)
              const nextTheme = {
                ...vCardData.theme,
                primaryColor: defaults.primaryColor,
                secondaryColor: defaults.secondaryColor,
                accentColor: defaults.accentColor,
                darkMode: defaults.darkMode,
              }
              const nextThemeConfig = buildPreviewMatchedThemeConfig(
                vCardData.themeConfig,
                nextTheme,
                cardAppearance,
                template
              )
              const allColorFields = [
                ...GENERAL_SETTINGS_FIELDS,
                ...MY_INFO_ACTION_FIELDS,
                ...HOME_PAGE_FIELDS,
                ...SOCIAL_LINK_FIELDS,
                ...ICON_FIELDS,
                ...NAV_BAR_FIELDS,
                ...MY_INFO_FIELDS,
              ]
              const nextDisplay = setCategoryResetColors(getDisplaySettingsFromVCard(vCardData), allColorFields)
              updateData('theme', nextTheme)
              updateData('themeConfig', nextThemeConfig)
              updateData('displaySettings', nextDisplay)
              void flushSave()
                .then(() => notify.success('Colors reset — public card matches preview defaults.'))
                .catch(() => notify.error('Colors updated locally; save failed. Try again.'))
            }}
          />
        </ColorLockFieldset>
      </SettingSection>

      <SettingSection title="Wallpaper style">
        <p className="mb-2 text-[13px] font-medium text-slate-500 dark:text-slate-400">
          Choose how your public vCard cover is painted. Image and video reuse Background Video/Image.
        </p>
        <div className="no-scrollbar flex gap-3 overflow-x-auto pt-2 pb-4">
          {(
            [
              {
                id: 'fill' as WallpaperStyleId,
                label: 'Fill',
                preview: <div className="h-12 w-12 rounded-[.625rem] bg-slate-200 dark:bg-[#1e2333]" />,
              },
              {
                id: 'gradient' as WallpaperStyleId,
                label: 'Gradient',
                preview: (
                  <div className="h-12 w-12 rounded-[.625rem] bg-linear-to-t from-[#B04C40] via-[#D1A0A6] to-[#A3C6D3]" />
                ),
              },
              {
                id: 'blur' as WallpaperStyleId,
                label: 'Blur',
                preview: <div className="h-12 w-12 rounded-[.625rem] bg-[#e2e4e9]" />,
              },
              {
                id: 'pattern' as WallpaperStyleId,
                label: 'Pattern',
                preview: (
                  <div className="grid h-12 w-12 grid-cols-3 grid-rows-3 gap-0.5 overflow-hidden rounded-[.625rem] bg-[#e2e4e9] p-1">
                    {[...Array(9)].map((_, i) => (
                      <div key={i} className="rounded-xs bg-white dark:bg-[#0b0f19]" />
                    ))}
                  </div>
                ),
              },
              {
                id: 'image' as WallpaperStyleId,
                label: 'Image',
                preview: (
                  <div className="flex h-12 w-12 items-center justify-center rounded-[.625rem] bg-[#e2e4e9]">
                    <ImageIcon className="h-5 w-5 text-slate-500 dark:text-slate-400" />
                  </div>
                ),
              },
              {
                id: 'video' as WallpaperStyleId,
                label: 'Video',
                preview: (
                  <div className="flex h-12 w-12 items-center justify-center rounded-[.625rem] bg-[#e2e4e9]">
                    <svg
                      className="h-5 w-5 text-slate-500 dark:text-slate-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                      />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                ),
              },
            ] as const
          ).map((opt) => (
            <OptionCard
              key={opt.id}
              label={opt.label}
              selected={wallpaperStyle === opt.id}
              disabled={opt.id === 'video' && !canBgVideo && wallpaperStyle !== 'video'}
              onClick={() => {
                if (opt.id === 'video' && !canBgVideo) return
                patchWallpaper({ style: opt.id })
              }}
            >
              {opt.preview}
            </OptionCard>
          ))}
        </div>

        {wallpaperStyle === 'fill' && (
          <div className="mb-4">
            <ColorPicker
              label="Fill color"
              value={wallpaper.fillColor || '#0a0a0a'}
              onChange={(fillColor) => patchWallpaper({ fillColor })}
            />
          </div>
        )}

        {wallpaperStyle === 'gradient' && (
          <>
            <SettingSection title="Gradient style">
              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => patchWallpaper({ gradientMode: 'custom' })}
                  className={cn(
                    'flex-1 rounded-2xl border py-4 text-sm font-semibold transition-all',
                    (wallpaper.gradientMode || 'custom') === 'custom'
                      ? 'border-primary-600 bg-primary-600/5 dark:bg-primary-500/15 dark:text-primary-400 dark:border-primary-500/30 text-slate-900 shadow-sm'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-800 dark:hover:bg-white/5'
                  )}
                >
                  Custom
                </button>
                <button
                  type="button"
                  onClick={() => patchWallpaper({ gradientMode: 'premade' })}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-2 rounded-2xl border py-4 text-sm font-semibold transition-all',
                    wallpaper.gradientMode === 'premade'
                      ? 'border-primary-600 bg-primary-600/5 dark:bg-primary-500/15 dark:text-primary-400 dark:border-primary-500/30 text-slate-900 shadow-sm'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-800 dark:hover:bg-white/5'
                  )}
                >
                  Pre-made
                </button>
              </div>
            </SettingSection>

            {(wallpaper.gradientMode || 'custom') === 'custom' ? (
              <div className="mb-4 space-y-3">
                <ColorPicker
                  label="Gradient from"
                  value={wallpaper.gradientFrom || '#B04C40'}
                  onChange={(gradientFrom) => patchWallpaper({ gradientFrom })}
                />
                <ColorPicker
                  label="Gradient to"
                  value={wallpaper.gradientTo || '#A3C6D3'}
                  onChange={(gradientTo) => patchWallpaper({ gradientTo })}
                />
              </div>
            ) : (
              <SettingSection title="Gradient">
                <div className="no-scrollbar flex gap-4 overflow-x-auto pt-2 pb-2">
                  {PREMADE_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      title={g.id}
                      onClick={() =>
                        patchWallpaper({
                          premadeId: g.id,
                          gradientFrom: g.from,
                          gradientTo: g.to,
                          gradientMode: 'premade',
                        })
                      }
                      className={cn(
                        'h-12 w-12 shrink-0 rounded-full border-2 shadow-lg transition-transform hover:scale-110',
                        wallpaper.premadeId === g.id ? 'border-primary-500 scale-110' : 'border-transparent'
                      )}
                      style={{ backgroundImage: g.css }}
                    />
                  ))}
                </div>
              </SettingSection>
            )}
          </>
        )}

        {wallpaperStyle === 'pattern' && (
          <div className="mb-4 space-y-4">
            <ColorPicker
              label="Pattern base color"
              value={wallpaper.fillColor || '#0a0a0a'}
              onChange={(fillColor) => patchWallpaper({ fillColor })}
            />
            <div className="flex gap-3">
              {(
                [
                  { id: 'dots' as WallpaperPatternId, label: 'Dots' },
                  { id: 'grid' as WallpaperPatternId, label: 'Grid' },
                  { id: 'diagonal' as WallpaperPatternId, label: 'Diagonal' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => patchWallpaper({ patternId: p.id })}
                  className={cn(
                    'flex-1 rounded-2xl border py-3 text-sm font-semibold transition-all',
                    (wallpaper.patternId || 'dots') === p.id
                      ? 'border-primary-600 bg-primary-600/5 dark:bg-primary-500/15 dark:text-primary-400 dark:border-primary-500/30 text-slate-900 shadow-sm'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-800 dark:hover:bg-white/5'
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {wallpaperNeedsMedia(wallpaperStyle) && (
          <VCardMediaField
            variant="inset"
            value={bgMediaUrl}
            onChange={(url) => setBackgroundMedia(url || '', { clearFrame: !url })}
            profileId={profileId}
            attachmentType={FIELD_BACKGROUND_MEDIA}
            accept={mediaAccept}
            allowVideo
            selectPlaceholder="Select media file"
            subtitle={
              wallpaperStyle === 'blur'
                ? 'Blurred cover • drag, zoom, and position'
                : wallpaperStyle === 'video'
                  ? 'Video loop • drag, zoom, and position'
                  : 'Cover image • drag, zoom, and position'
            }
            previewKind="auto"
            previewClassName="aspect-video max-h-56"
            frameLayout="feature"
            mediaFrame={display.fields[FIELD_BACKGROUND_MEDIA]?.mediaFrame}
            onMediaFrameChange={(mediaFrame) => patchField(FIELD_BACKGROUND_MEDIA, { mediaFrame })}
          >
            <MediaSourceActions
              mode={canBgVideo ? 'both' : 'image'}
              profileId={profileId}
              fieldKey={FIELD_BACKGROUND_MEDIA}
              attachmentType={FIELD_BACKGROUND_MEDIA}
              onSelect={(asset) => setBackgroundMedia(asset.url)}
            />
          </VCardMediaField>
        )}

        {wallpaperSupportsImageOverlay(wallpaperStyle) ? (
          <div className="mt-4 space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-white/10 dark:bg-white/3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[.8125rem] font-bold text-slate-900 dark:text-white">Image overlay</p>
                <p className="mt-0.5 text-[.75rem] font-medium text-slate-500 dark:text-slate-400">
                  Tint the cover media. Turn off to show the image with no wash.
                </p>
              </div>
              <Toggle
                checked={wallpaperImageOverlayEnabled(wallpaper)}
                onChange={(imageOverlayEnabled) =>
                  patchWallpaper({
                    imageOverlayEnabled,
                    imageOverlayPrefsVersion: IMAGE_OVERLAY_PREFS_VERSION,
                  })
                }
              />
            </div>

            {wallpaperImageOverlayEnabled(wallpaper) ? (
              <div className="space-y-3 border-t border-slate-200/70 pt-3 dark:border-white/10">
                <div className="flex gap-2">
                  {(
                    [
                      { id: 'accent' as const, label: 'Accent color' },
                      { id: 'custom' as const, label: 'Custom color' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchWallpaper({ imageOverlaySource: opt.id })}
                      className={cn(
                        'flex-1 rounded-2xl border py-3 text-sm font-semibold transition-all',
                        (wallpaper.imageOverlaySource || 'accent') === opt.id
                          ? 'border-primary-600 bg-primary-600/5 dark:border-primary-500/30 dark:bg-primary-500/15 dark:text-primary-400 text-slate-900 shadow-sm'
                          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-800 dark:hover:bg-white/5'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {(wallpaper.imageOverlaySource || 'accent') === 'accent' ? (
                  <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-white/10 dark:bg-[#070a13]">
                    <span className="text-[.8125rem] font-semibold text-slate-900 dark:text-white">
                      Using global accent
                    </span>
                    <span
                      className="h-7 w-7 shrink-0 rounded-full border border-slate-200 shadow-inner dark:border-white/15"
                      style={{ backgroundColor: liveAccent }}
                      title={liveAccent}
                    />
                  </div>
                ) : (
                  <ColorPicker
                    label="Overlay color"
                    value={wallpaper.imageOverlayColor || liveAccent || '#0a0a0a'}
                    onChange={(imageOverlayColor) => patchWallpaper({ imageOverlayColor })}
                  />
                )}

                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-white/10 dark:bg-[#070a13]">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-[.8125rem] font-semibold text-slate-900 dark:text-white">
                      Overlay strength
                    </span>
                    <span className="font-mono text-[.75rem] font-medium text-slate-500 dark:text-slate-400">
                      {wallpaper.imageOverlayOpacity ?? 35}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={90}
                    step={1}
                    value={wallpaper.imageOverlayOpacity ?? 35}
                    onChange={(e) => patchWallpaper({ imageOverlayOpacity: Number(e.target.value) })}
                    className="accent-primary-600 w-full"
                    aria-label="Overlay strength"
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </SettingSection>

      <div className="pt-20"></div>
    </div>
  )
}

function CardIntegrationsPanel() {
  const { user } = useAuth()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 pb-12">
      <SettingSection title="Canva Integration">
        <CanvaConnectRow userId={user?.uid} variant="status" />
      </SettingSection>
      <SettingSection title="AI Assistance">
        <CardAiAssistancePanel />
      </SettingSection>
    </div>
  )
}

type PopupMode = 'light' | 'dark'

/**
 * Card Settings → My Info → popup colors for the public card's My Info popup (mobile view).
 * Popup background, labels (+ icons and name), label data, and info row background, each for
 * light and dark mode. Saved on two display fields so they sync like every other card color.
 */
const MyInfoPopupColorsCard: React.FC<{
  popup: DisplayFieldConfig
  rows: DisplayFieldConfig
  onPatchPopup: (patch: Partial<DisplayFieldConfig>) => void
  onPatchRows: (patch: Partial<DisplayFieldConfig>) => void
  themeDefaults: {
    light: { text: string; bg: string; icon: string }
    dark: { text: string; bg: string; icon: string }
  }
}> = ({ popup, rows, onPatchPopup, onPatchRows, themeDefaults }) => {
  const popupRef = useRef(popup)
  const rowsRef = useRef(rows)
  useEffect(() => {
    popupRef.current = popup
    rowsRef.current = rows
  }, [popup, rows])

  // Set one channel only (no auto "readable text" fill: each color here is chosen on its own).
  const setPopup = (mode: PopupMode, channel: keyof DisplayFieldModeColors, color: string) => {
    const current = popupRef.current
    const next = { [mode]: { ...(current[mode] || {}), [channel]: color } } as Partial<DisplayFieldConfig>
    popupRef.current = { ...current, ...next }
    onPatchPopup(next)
  }
  const setRow = (mode: PopupMode, color: string) => {
    const current = rowsRef.current
    const next = { [mode]: { ...(current[mode] || {}), backgroundColor: color } } as Partial<DisplayFieldConfig>
    rowsRef.current = { ...current, ...next }
    onPatchRows(next)
  }
  const hasOverrides = fieldHasColorOverrides(popup) || fieldHasColorOverrides(rows)
  const fallbackBg = (mode: PopupMode) => (mode === 'dark' ? '#0b1018' : '#ffffff')

  return (
    <div className="relative flex min-w-0 flex-col rounded-[1.25rem] border border-black/5 bg-white p-5 shadow-sm md:col-span-2 dark:border-white/5 dark:bg-[#0b0f19]">
      <h3 className="text-[.9375rem] font-bold text-slate-900 dark:text-white">My Info popup colors</h3>
      <p className="mt-0.5 text-[.75rem] font-medium text-slate-500 dark:text-slate-400">
        Colors of the My Info popup on the public card (mobile view). Leave as is to follow the card&apos;s global
        colors.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {(['light', 'dark'] as const).map((mode) => (
          <div key={mode} className="flex flex-col gap-2" data-testid={`my-info-popup-${mode}`}>
            <p className="text-[.6875rem] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              {mode === 'light' ? 'Light theme' : 'Dark theme'}
            </p>
            <ColorPicker
              label="Popup background"
              value={popup[mode]?.backgroundColor || fallbackBg(mode)}
              onChange={(color) => setPopup(mode, 'backgroundColor', color)}
            />
            <ColorPicker
              label="Row background"
              value={rows[mode]?.backgroundColor || fallbackBg(mode)}
              onChange={(color) => setRow(mode, color)}
            />
            <ColorPicker
              label="Label (titles, icons, name)"
              value={popup[mode]?.iconColor || themeDefaults[mode].icon}
              onChange={(color) => setPopup(mode, 'iconColor', color)}
            />
            <ColorPicker
              label="Label data (values)"
              value={popup[mode]?.textColor || themeDefaults[mode].text}
              onChange={(color) => setPopup(mode, 'textColor', color)}
            />
          </div>
        ))}
      </div>
      {hasOverrides ? (
        <button
          type="button"
          onClick={() => {
            const clear = {
              textColor: undefined,
              backgroundColor: undefined,
              iconColor: undefined,
              light: undefined,
              dark: undefined,
            }
            onPatchPopup(clear)
            onPatchRows(clear)
          }}
          className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-3 text-[.75rem] font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to global colors
        </button>
      ) : null}
    </div>
  )
}

type PopupColorPicker = {
  /** Display field the color is stored on. */
  field: string
  channel: keyof DisplayFieldModeColors
  label: string
  /** Shown while nothing is saved (the popup's built-in look). */
  fallback: { light: string; dark: string }
}

/**
 * Light + dark color pickers for one public-card popup, each saved on a display field channel so
 * it syncs and resets like every other card color. Used by Card Settings → Notes Popup.
 */
const PopupColorSettingsCard: React.FC<{
  title: string
  description: string
  pickers: PopupColorPicker[]
  fields: Record<string, DisplayFieldConfig | undefined>
  onPatch: (field: string, patch: Partial<DisplayFieldConfig>) => void
}> = ({ title, description, pickers, fields, onPatch }) => {
  const fieldsRef = useRef(fields)
  useEffect(() => {
    fieldsRef.current = fields
  }, [fields])
  const setColor = (picker: PopupColorPicker, mode: PopupMode, color: string) => {
    const current = fieldsRef.current[picker.field] ?? { visible: true }
    const next = { [mode]: { ...(current[mode] || {}), [picker.channel]: color } } as Partial<DisplayFieldConfig>
    fieldsRef.current = { ...fieldsRef.current, [picker.field]: { ...current, ...next } }
    onPatch(picker.field, next)
  }
  const keys = [...new Set(pickers.map((p) => p.field))]
  const hasOverrides = keys.some((key) => {
    const config = fields[key]
    return config ? fieldHasColorOverrides(config) : false
  })

  return (
    <div className="relative flex min-w-0 flex-col rounded-[1.25rem] border border-black/5 bg-white p-5 shadow-sm md:col-span-2 dark:border-white/5 dark:bg-[#0b0f19]">
      <h3 className="text-[.9375rem] font-bold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-0.5 text-[.75rem] font-medium text-slate-500 dark:text-slate-400">{description}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {(['light', 'dark'] as const).map((mode) => (
          <div key={mode} className="flex flex-col gap-2" data-testid={`popup-colors-${mode}`}>
            <p className="text-[.6875rem] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              {mode === 'light' ? 'Light theme' : 'Dark theme'}
            </p>
            {pickers.map((picker) => (
              <ColorPicker
                key={`${picker.field}-${picker.channel}`}
                label={picker.label}
                value={fields[picker.field]?.[mode]?.[picker.channel] || picker.fallback[mode]}
                onChange={(color) => setColor(picker, mode, color)}
              />
            ))}
          </div>
        ))}
      </div>
      {hasOverrides ? (
        <button
          type="button"
          onClick={() => {
            for (const key of keys) {
              onPatch(key, {
                textColor: undefined,
                backgroundColor: undefined,
                iconColor: undefined,
                light: undefined,
                dark: undefined,
              })
            }
          }}
          className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-3 text-[.75rem] font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to default colors
        </button>
      ) : null}
    </div>
  )
}

const NP = NOTES_POPUP_FIELDS
const NOTES_POPUP_PICKERS: PopupColorPicker[] = [
  {
    field: NP.popup,
    channel: 'backgroundColor',
    label: 'Popup background',
    fallback: { light: '#fffdf5', dark: '#fffdf5' },
  },
  {
    field: NP.header,
    channel: 'backgroundColor',
    label: 'Header background',
    fallback: { light: '#ebdcb7', dark: '#ebdcb7' },
  },
  {
    field: NP.popup,
    channel: 'iconColor',
    label: 'Title (and icons)',
    fallback: { light: '#000000', dark: '#000000' },
  },
  {
    field: NP.popup,
    channel: 'textColor',
    label: 'Description and notes text',
    fallback: { light: '#000000', dark: '#000000' },
  },
  { field: NP.labels, channel: 'textColor', label: 'Field labels', fallback: { light: '#000000', dark: '#000000' } },
  {
    field: NP.inputs,
    channel: 'backgroundColor',
    label: 'Input background',
    fallback: { light: '#fdfaf2', dark: '#fdfaf2' },
  },
  { field: NP.inputs, channel: 'textColor', label: 'Input text', fallback: { light: '#000000', dark: '#000000' } },
  { field: NP.inputs, channel: 'iconColor', label: 'Input border', fallback: { light: '#ebdcb7', dark: '#ebdcb7' } },
  {
    field: NP.button,
    channel: 'backgroundColor',
    label: 'Button background',
    fallback: { light: '#ca8a04', dark: '#ca8a04' },
  },
  { field: NP.button, channel: 'textColor', label: 'Button text', fallback: { light: '#ffffff', dark: '#ffffff' } },
]

const FieldCard: React.FC<{
  title: string
  config: DisplayFieldConfig
  onPatch: (patch: Partial<DisplayFieldConfig>) => void
  themeDefaults: {
    light: { text: string; bg: string; icon: string }
    dark: { text: string; bg: string; icon: string }
  }
  showTextCol?: boolean
  showBgCol?: boolean
  iconColLabel?: string
  showInput?: boolean
  toggleLabel?: string
}> = ({
  title,
  config,
  onPatch,
  themeDefaults,
  showTextCol = false,
  showBgCol = false,
  iconColLabel = '',
  showInput = false,
  toggleLabel = '',
}) => {
  const showColors = showTextCol || showBgCol || Boolean(iconColLabel)
  const lightValues = getFieldModePickerValues(config, 'light', themeDefaults.light)
  const darkValues = getFieldModePickerValues(config, 'dark', themeDefaults.dark)
  const hasOverrides = fieldHasColorOverrides(config)
  const configRef = useRef(config)
  useEffect(() => {
    configRef.current = config
  }, [config])

  const patchMode = (mode: 'light' | 'dark', patch: Partial<DisplayFieldModeColors>) => {
    const nextPatch = buildModeColorPatch(configRef.current, mode, patch)
    configRef.current = {
      ...configRef.current,
      ...nextPatch,
    }
    onPatch(nextPatch)
  }

  return (
    <div className="relative flex h-full min-w-0 flex-col rounded-[1.25rem] border border-black/5 bg-white p-5 shadow-sm transition-all hover:border-black/10 hover:shadow-md dark:border-white/5 dark:bg-[#0b0f19] dark:hover:border-white/10">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[.9375rem] font-bold text-slate-900 dark:text-white">{title}</h3>
          {toggleLabel ? (
            <p className="mt-0.5 text-[.75rem] font-medium text-slate-500 dark:text-slate-400">{toggleLabel}</p>
          ) : (
            <p className="mt-0.5 text-[.75rem] font-medium text-slate-500 dark:text-slate-400">
              Manage visibility and light/dark colors
            </p>
          )}
        </div>
        <Toggle checked={config.visible} onChange={(visible) => onPatch({ visible })} />
      </div>

      {(showInput || showColors) && (
        <div className="mt-5 flex flex-col gap-3">
          {showInput && (
            <input
              type="text"
              value={config.customValue ?? ''}
              onChange={(e) => onPatch({ customValue: e.target.value })}
              placeholder="Enter URL or value..."
              className="focus:border-primary-500 focus:ring-primary-500 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[.8125rem] font-medium text-slate-900 shadow-sm transition-shadow outline-none focus:ring-1 dark:border-white/10 dark:bg-slate-800 dark:text-white"
            />
          )}

          {showColors && (
            <div className="mt-1 flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[.6875rem] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                    Light theme
                  </p>
                  <span className="text-[.625rem] font-medium text-slate-400 dark:text-slate-500">
                    Defaults from Template colors
                  </span>
                </div>
                {showBgCol && (
                  <ColorPicker
                    label="Background color"
                    value={lightValues.bg}
                    onChange={(backgroundColor) => patchMode('light', { backgroundColor })}
                  />
                )}
                {(showTextCol || iconColLabel) && (
                  <ColorPicker
                    label={iconColLabel || 'Text / icon color'}
                    value={iconColLabel ? lightValues.icon : lightValues.text}
                    onChange={(color) =>
                      patchMode('light', iconColLabel ? { iconColor: color, textColor: color } : { textColor: color })
                    }
                  />
                )}
              </div>

              <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 dark:border-white/5">
                <p className="text-[.6875rem] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  Dark theme
                </p>
                {showBgCol && (
                  <ColorPicker
                    label="Background color"
                    value={darkValues.bg}
                    onChange={(backgroundColor) => patchMode('dark', { backgroundColor })}
                  />
                )}
                {(showTextCol || iconColLabel) && (
                  <ColorPicker
                    label={iconColLabel || 'Text / icon color'}
                    value={iconColLabel ? darkValues.icon : darkValues.text}
                    onChange={(color) =>
                      patchMode('dark', iconColLabel ? { iconColor: color, textColor: color } : { textColor: color })
                    }
                  />
                )}
              </div>

              {hasOverrides ? (
                <button
                  type="button"
                  onClick={() =>
                    onPatch({
                      textColor: undefined,
                      backgroundColor: undefined,
                      iconColor: undefined,
                      light: undefined,
                      dark: undefined,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-3 text-[.75rem] font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset to global colors
                </button>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function buildSeoGenerateBody(
  vCardData: ReturnType<typeof useVCard>['vCardData'],
  seo: ReturnType<typeof normalizeCardSeo>
) {
  const services = (vCardData.services ?? [])
    .map((service) => service.title?.trim() || service.type?.trim() || '')
    .filter(Boolean)
    .slice(0, 12)

  return {
    name: vCardData.personal?.fullName?.trim() || '',
    company: vCardData.personal?.company?.trim() || '',
    designation: vCardData.personal?.designation?.trim() || '',
    profession: vCardData.personal?.profession?.trim() || '',
    about: vCardData.personal?.about?.trim() || '',
    address: vCardData.personal?.address?.trim() || '',
    zipCode: vCardData.personal?.zipCode?.trim() || '',
    website: vCardData.personal?.website?.trim() || '',
    services,
    metaTitle: seo.metaTitle,
    metaDescription: seo.metaDescription,
  }
}

function SeoGenerateButton({ busy, disabled, onClick }: { busy: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <Button type="button" size="sm" variant="secondary" loading={busy} disabled={disabled || busy} onClick={onClick}>
      {busy ? null : <Sparkles className="h-3.5 w-3.5" />}
      Generate with AI
    </Button>
  )
}

function CardSeoPanel() {
  const { vCardData, updateData, cardId, isCreateMode } = useVCard()
  const seo = normalizeCardSeo(vCardData.seo)
  const seoRef = useRef(seo)
  const [keywordInput, setKeywordInput] = useState('')
  const [generating, setGenerating] = useState<'title' | 'description' | 'keywords' | null>(null)
  const visibleKeywords = ownerSeoKeywords(seo.metaKeywords)
  const profileId = cardId && !isLocalTempId(cardId) ? cardId : undefined
  const isLinkedCard = isCorporateMemberEditorCard(vCardData)

  useEffect(() => {
    seoRef.current = seo
  }, [seo])

  const updateSeo = (patch: Partial<typeof seo>) => {
    const next = normalizeCardSeo({ ...seoRef.current, ...patch })
    seoRef.current = next
    updateData('seo', next)
  }

  const addKeyword = (raw: string) => {
    const value = raw.trim()
    if (!value) return
    updateSeo({ metaKeywords: normalizeSeoKeywords([...ownerSeoKeywords(seoRef.current.metaKeywords), value]) })
    setKeywordInput('')
  }

  const removeKeyword = (keyword: string) => {
    updateSeo({
      metaKeywords: ownerSeoKeywords(seoRef.current.metaKeywords).filter((item) => item !== keyword),
    })
  }

  const handleKeywordKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    addKeyword(keywordInput)
  }

  const generateField = async (field: 'title' | 'description' | 'keywords') => {
    const current = seoRef.current
    if (field === 'keywords' && !current.metaTitle.trim() && !current.metaDescription.trim()) {
      notify.info('Add a meta title or description first so AI can suggest keywords.')
      return
    }

    setGenerating(field)
    try {
      const data = await cardAgentJson<{
        metaTitle?: string
        metaDescription?: string
        keywords?: string[]
      }>('generate-seo', { field, ...buildSeoGenerateBody(vCardData, current) })

      if (field === 'title' && data.metaTitle?.trim()) {
        updateSeo({ metaTitle: data.metaTitle })
        notify.success('Meta title generated.')
        const nextTitle = data.metaTitle.trim()
        const description = seoRef.current.metaDescription.trim()
        if (description) {
          setGenerating('keywords')
          const keywordData = await cardAgentJson<{ keywords?: string[] }>('generate-seo', {
            field: 'keywords',
            ...buildSeoGenerateBody(vCardData, { ...seoRef.current, metaTitle: nextTitle }),
          })
          if (keywordData.keywords?.length) {
            updateSeo({ metaKeywords: normalizeSeoKeywords(keywordData.keywords) })
            notify.success('Keywords suggested from your title and description.')
          }
        }
        return
      }

      if (field === 'description' && data.metaDescription?.trim()) {
        updateSeo({ metaDescription: data.metaDescription })
        notify.success('Meta description generated.')
        const nextDescription = data.metaDescription.trim()
        const title = seoRef.current.metaTitle.trim()
        if (title) {
          setGenerating('keywords')
          const keywordData = await cardAgentJson<{ keywords?: string[] }>('generate-seo', {
            field: 'keywords',
            ...buildSeoGenerateBody(vCardData, { ...seoRef.current, metaDescription: nextDescription }),
          })
          if (keywordData.keywords?.length) {
            updateSeo({ metaKeywords: normalizeSeoKeywords(keywordData.keywords) })
            notify.success('Keywords suggested from your title and description.')
          }
        }
        return
      }

      if (field === 'keywords' && data.keywords?.length) {
        updateSeo({ metaKeywords: normalizeSeoKeywords(data.keywords) })
        notify.success('Keywords generated.')
      }
    } catch (error) {
      notify.error(error instanceof Error ? error.message : 'Could not generate SEO. Try again.')
    } finally {
      setGenerating(null)
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <p className="text-[.8125rem] leading-relaxed font-semibold text-slate-500">
        SEO for this card — meta title, description, keywords, Open Graph / JSON-LD share image, browser-tab favicon,
        and Add to Home Screen icon. Social tags and structured data are built automatically. Without a custom favicon,
        the vBiz Me icon is used in the browser tab.
      </p>
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/10 dark:bg-white/2">
        <h4 className="text-sm font-black text-slate-900 dark:text-white">Card metadata</h4>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="card-seo-meta-title" className="text-xs font-bold text-slate-600 dark:text-slate-300">
            Meta title
          </label>
          <SeoGenerateButton
            busy={generating === 'title'}
            disabled={Boolean(generating)}
            onClick={() => void generateField('title')}
          />
        </div>
        <input
          id="card-seo-meta-title"
          type="text"
          value={seo.metaTitle}
          onChange={(event) => updateSeo({ metaTitle: event.target.value })}
          placeholder="Example: Maya Design Studio | Brand Designer"
          maxLength={MAX_SEO_TITLE_LENGTH}
          className={cardInputClasses}
        />
        <p className="text-[.6875rem] font-semibold text-slate-400">
          {seo.metaTitle.length}/{MAX_SEO_TITLE_LENGTH}
        </p>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="card-seo-meta-description" className="text-xs font-bold text-slate-600 dark:text-slate-300">
            Meta description
          </label>
          <SeoGenerateButton
            busy={generating === 'description'}
            disabled={Boolean(generating)}
            onClick={() => void generateField('description')}
          />
        </div>
        <textarea
          id="card-seo-meta-description"
          value={seo.metaDescription}
          onChange={(event) => updateSeo({ metaDescription: event.target.value })}
          placeholder="Example: Discover Maya Design Studio's services, work, and contact details."
          maxLength={MAX_SEO_DESCRIPTION_LENGTH}
          className={cn(cardInputClasses, 'min-h-27.5 resize-none')}
        />
        <p className="text-[.6875rem] font-semibold text-slate-400">
          {seo.metaDescription.length}/{MAX_SEO_DESCRIPTION_LENGTH}
        </p>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="card-seo-keyword-input" className="text-xs font-bold text-slate-600 dark:text-slate-300">
            Meta keywords
          </label>
          <SeoGenerateButton
            busy={generating === 'keywords'}
            disabled={Boolean(generating)}
            onClick={() => void generateField('keywords')}
          />
        </div>
        <div
          className={cn(
            cardInputClasses,
            'focus-within:border-primary-500 focus-within:ring-primary-500 flex min-h-13 flex-wrap items-center gap-2 py-2.5 focus-within:ring-1'
          )}
        >
          {visibleKeywords.map((keyword) => (
            <span
              key={keyword}
              className="border-primary-200/80 bg-primary-50 text-primary-700 dark:border-primary-500/25 dark:bg-primary-500/10 dark:text-primary-300 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[.75rem] font-semibold"
            >
              {keyword}
              <button
                type="button"
                onClick={() => removeKeyword(keyword)}
                className="hover:bg-primary-100 hover:text-primary-900 dark:hover:bg-primary-500/20 dark:hover:text-primary-200 rounded-md p-0.5 transition-colors"
                aria-label={`Remove keyword ${keyword}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <input
            id="card-seo-keyword-input"
            type="text"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onKeyDown={handleKeywordKeyDown}
            disabled={visibleKeywords.length >= MAX_OWNER_SEO_KEYWORDS}
            placeholder={
              visibleKeywords.length >= MAX_OWNER_SEO_KEYWORDS ? 'Keyword limit reached' : 'Add keyword and press Enter'
            }
            maxLength={80}
            className="min-w-30 flex-1 bg-transparent py-1 text-[.8125rem] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
          />
        </div>
        <p className="text-[.6875rem] font-semibold text-slate-400">
          {visibleKeywords.length}/{MAX_OWNER_SEO_KEYWORDS} keywords. vBiz Me platform keywords are added automatically
          and stay hidden here.
        </p>

        <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-white/10">
          <label className="text-xs font-bold text-slate-600 dark:text-slate-300">SEO / Open Graph image</label>
          <p className="text-[.6875rem] font-semibold text-slate-400">
            {isLinkedCard
              ? 'Used for link previews and share cards on this linked card only — never the corporate owner image. VCF photo order: profile → About Me → Home Screen → this Open Graph image.'
              : 'Used for link previews (Open Graph, Twitter) and JSON-LD. VCF photo order: profile → About Me → Home Screen → this Open Graph image.'}
          </p>
          <VCardMediaField
            variant="inset"
            value={seo.seoImage}
            onChange={(url) => updateSeo({ seoImage: url || '' })}
            profileId={profileId}
            attachmentType="SEO Image"
            accept="image/*"
            selectPlaceholder={isCreateMode ? 'Select SEO image' : 'Upload SEO image'}
            subtitle="Square or landscape image • recommended 1200×630"
            previewKind="image"
            previewClassName="aspect-video max-h-48"
          >
            <MediaSourceActions
              mode="image"
              profileId={profileId}
              fieldKey="SEO Image"
              attachmentType="SEO Image"
              onSelect={(asset) => updateSeo({ seoImage: asset.url })}
            />
          </VCardMediaField>
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-white/10">
          <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Browser tab favicon</label>
          <p className="text-[.6875rem] font-semibold text-slate-400">
            Square icon shown in the browser tab for this public card. Leave empty to use the default vBiz Me icon.
          </p>
          <VCardMediaField
            variant="inset"
            value={seo.faviconUrl}
            onChange={(url) => updateSeo({ faviconUrl: url || '' })}
            profileId={profileId}
            attachmentType="SEO Favicon"
            accept="image/*"
            selectPlaceholder={isCreateMode ? 'Select favicon' : 'Upload favicon'}
            subtitle="Square PNG or WebP • recommended 192×192 or 512×512"
            previewKind="image"
            previewClassName="aspect-square max-h-28 max-w-28"
          >
            <MediaSourceActions
              mode="image"
              profileId={profileId}
              fieldKey="Favicon"
              attachmentType="Favicon"
              onSelect={(asset) => updateSeo({ faviconUrl: asset.url })}
            />
          </VCardMediaField>
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-white/10">
          <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Add to Home Screen icon</label>
          <p className="text-[.6875rem] font-semibold text-slate-400">
            {isLinkedCard
              ? 'Used for Add to Home Screen on this linked card only. VCF also uses it after profile and About Me (never the corporate owner image).'
              : 'Image used when someone installs this card as a PWA / Save to Home Screen shortcut. VCF uses it after profile and About Me, before the Open Graph image.'}
          </p>
          <VCardMediaField
            variant="inset"
            value={seo.pwaHomeScreenIconUrl}
            onChange={(url) => updateSeo({ pwaHomeScreenIconUrl: url || '' })}
            profileId={profileId}
            attachmentType="PWA Home Screen Icon"
            accept="image/*"
            selectPlaceholder={isCreateMode ? 'Select Home Screen icon' : 'Upload Home Screen icon'}
            subtitle="Square PNG or WebP • recommended 512×512"
            previewKind="image"
            previewClassName="aspect-square max-h-28 max-w-28"
          >
            <MediaSourceActions
              mode="image"
              profileId={profileId}
              fieldKey="PWA Home Screen Icon"
              attachmentType="PWA Home Screen Icon"
              onSelect={(asset) => updateSeo({ pwaHomeScreenIconUrl: asset.url })}
            />
          </VCardMediaField>
        </div>
      </div>
    </div>
  )
}

function AiAgentTrainModal({
  open,
  onClose,
  onTrained,
  profileId,
  allowSkip = false,
  title = 'Train AI Assistance',
  subtitle = 'Upload docs or describe your business — the assistant reads this and uses it when talking to guests.',
}: {
  open: boolean
  onClose: () => void
  onTrained: (summary: string) => void
  profileId: string
  allowSkip?: boolean
  title?: string
  subtitle?: string
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [about, setAbout] = useState('')
  const [step, setStep] = useState<'form' | 'training' | 'done'>('form')
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const handleTrain = async () => {
    if (!about.trim() && files.length === 0) {
      setError('Upload a document or write about your business first.')
      return
    }
    setError(null)
    setStep('training')
    try {
      if (about.trim()) {
        await patchAssistantConfig(profileId, { businessBrief: about.trim() })
      }
      await extractAssistantKnowledge(profileId, about, files)
      const summary =
        about.trim().slice(0, 120) ||
        (files.length === 1 ? `Trained from ${files[0].name}` : `Trained from ${files.length} files`)
      onTrained(summary)
      setStep('done')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not train the assistant.'
      setError(message)
      setStep('form')
    }
  }

  return (
    <div
      className="fixed inset-0 z-120 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[1.75rem] border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-[1.75rem] sm:p-7 dark:border-white/10 dark:bg-[#0b0f19]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex items-center gap-3 pr-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-100 bg-violet-50 dark:border-violet-500/20 dark:bg-violet-500/15">
            <Bot className="h-6 w-6 text-violet-600 dark:text-violet-300" />
          </span>
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">{title}</h3>
            <p className="text-[.75rem] font-semibold text-slate-500">{subtitle}</p>
          </div>
        </div>

        {step === 'form' && (
          <div className="space-y-5">
            {allowSkip ? (
              <p className="rounded-xl border border-emerald-200/70 bg-emerald-50/80 px-3 py-2 text-[.75rem] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                Payment successful — AI Assistance is active. Training is optional; a default assistant format is
                already ready.
              </p>
            ) : null}
            <div>
              <p className="mb-2 text-[.6875rem] font-black tracking-wider text-slate-400 uppercase">
                Information document upload
              </p>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,image/*,.png,.jpg,.jpeg,.webp"
                multiple
                className="hidden"
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/80 px-4 py-8 text-center transition-colors hover:border-violet-400/50 dark:border-white/15 dark:bg-white/3"
              >
                <Upload className="mx-auto mb-2 h-6 w-6 text-violet-500" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Drop or choose files</p>
                <p className="mt-1 text-[.6875rem] font-semibold text-slate-400">
                  PDF, DOCX, TXT, MD, and images (including scanned documents)
                </p>
              </button>
              {files.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {files.map((f) => (
                    <li
                      key={f.name + f.size}
                      className="flex items-center gap-2 text-[.75rem] font-semibold text-slate-600 dark:text-slate-300"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0 text-violet-500" />
                      <span className="truncate">{f.name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="mb-2 text-[.6875rem] font-black tracking-wider text-slate-400 uppercase">
                Write about your business
              </p>
              <textarea
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Services, audience, tone, FAQs, offers — anything the agent should know…"
                className={cn(cardInputClasses, 'min-h-35 resize-none')}
              />
            </div>

            <button
              type="button"
              onClick={handleTrain}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 py-3.5 text-[.8125rem] font-black tracking-wider text-white uppercase hover:bg-violet-700 active:scale-[0.98]"
            >
              <Sparkles className="h-4 w-4" /> Read & train assistant
            </button>
            {allowSkip ? (
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl border border-slate-200 py-3 text-[.75rem] font-bold tracking-wider text-slate-600 uppercase dark:border-white/10 dark:text-slate-300"
              >
                Skip for now
              </button>
            ) : null}
            {error ? <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p> : null}
          </div>
        )}

        {step === 'training' && (
          <div className="py-12 text-center">
            <Loader2 className="mx-auto mb-4 h-10 w-10 animate-spin text-violet-500" />
            <p className="text-sm font-black text-slate-900 dark:text-white">Reading & training…</p>
            <p className="mt-1 text-[.75rem] font-semibold text-slate-500">
              The assistant is learning how to talk about your business with guests.
            </p>
          </div>
        )}

        {step === 'done' && (
          <div className="py-12 text-center">
            <CheckCircle2 className="mx-auto mb-4 h-10 w-10 text-emerald-500" />
            <p className="text-sm font-black text-slate-900 dark:text-white">Assistant trained</p>
            <p className="mt-1 text-[.75rem] font-semibold text-slate-500">
              Ready to chat with guests using your business knowledge.
            </p>
            <button
              type="button"
              onClick={() => {
                setStep('form')
                setFiles([])
                setAbout('')
                onClose()
              }}
              className="mt-5 rounded-xl bg-violet-600 px-5 py-2.5 text-xs font-black text-white uppercase"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function CardAiAssistancePanel() {
  const { cardId, vCardData, updateData } = useVCard()
  const searchParams = useSearchParams()
  const { allow_ai_assistance: canUseAiAssistance, isLoading: entitlementsLoading } = usePackageAccess()
  const [createAiCheckout, { isLoading: checkoutBusy }] = useCreateAiAssistanceCheckoutMutation()
  const active = isAiAssistanceEnabled(vCardData.aiAssistanceEnabled, vCardData.slug)
  const [showTrain, setShowTrain] = useState(false)
  const [showUpgrade, setShowUpgrade] = useState(false)
  const [postPayTrain, setPostPayTrain] = useState(false)
  const [lastTrain, setLastTrain] = useState<string | null>(null)
  const [knowledge, setKnowledge] = useState<AssistantKnowledgeItem[]>([])
  const [loadingKnowledge, setLoadingKnowledge] = useState(false)
  const [configBusy, setConfigBusy] = useState(false)
  const handledBillingRef = useRef<string | null>(null)
  const readyPollRef = useRef(0)

  const refreshTraining = useCallback(async () => {
    if (!cardId || isLocalTempId(cardId) || !canUseAiAssistance) return
    setLoadingKnowledge(true)
    try {
      const [config, items] = await Promise.all([getAssistantConfig(cardId), getAssistantKnowledge(cardId)])
      setKnowledge(items)
      setLastTrain(config.lastTrainedSummary || config.lastTrainedAt || items[0]?.createdAt || null)
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Could not load assistant training.')
    } finally {
      setLoadingKnowledge(false)
    }
  }, [cardId, canUseAiAssistance])

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshTraining(), 0)
    return () => window.clearTimeout(timer)
  }, [refreshTraining])

  const enableAssistantOnCard = useCallback(async () => {
    updateData('aiAssistanceEnabled', true)
    if (!cardId || isLocalTempId(cardId)) return
    setConfigBusy(true)
    try {
      await patchAssistantConfig(cardId, { enabled: true })
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Could not activate AI Assistance on this card.')
    } finally {
      setConfigBusy(false)
    }
  }, [cardId, updateData])

  useEffect(() => {
    const flag = searchParams.get('aiAssistance')
    if (!flag || handledBillingRef.current === flag) return
    handledBillingRef.current = flag

    if (flag === 'cancel') {
      notify.info('AI Assistance checkout was cancelled. You can start again anytime.')
      return
    }

    if (flag !== 'success') return

    void (async () => {
      notify.success('Payment received. Unlocking AI Assistance…')
      // Give the Stripe webhook a moment, then refresh entitlements via a hard reload of access.
      await new Promise((resolve) => window.setTimeout(resolve, 1200))
      const scopedCardId = cardId && !isLocalTempId(cardId) ? cardId : undefined
      window.location.replace(
        buildIntegrationSettingsPath('/vcards/edit', {
          cardId: scopedCardId,
          query: { aiAssistance: 'ready' },
        })
      )
    })()
  }, [cardId, searchParams])

  useEffect(() => {
    const flag = searchParams.get('aiAssistance')
    if (flag !== 'ready' || entitlementsLoading) return
    if (handledBillingRef.current === 'ready-done') return

    if (!canUseAiAssistance) {
      if (readyPollRef.current >= 8) {
        handledBillingRef.current = 'ready-done'
        notify.info('Payment received. Unlock may take a minute — refresh this page if AI Assistance stays locked.')
        return
      }
      readyPollRef.current += 1
      const timer = window.setTimeout(() => {
        window.location.reload()
      }, 1500)
      return () => window.clearTimeout(timer)
    }

    handledBillingRef.current = 'ready-done'
    void (async () => {
      if (!active) await enableAssistantOnCard()
      setPostPayTrain(true)
      setShowTrain(true)
    })()
  }, [active, canUseAiAssistance, enableAssistantOnCard, entitlementsLoading, searchParams])

  const toggleAssistant = async () => {
    if (!canUseAiAssistance) {
      setShowUpgrade(true)
      return
    }
    const next = !active
    updateData('aiAssistanceEnabled', next)
    if (!cardId || isLocalTempId(cardId)) return
    setConfigBusy(true)
    try {
      await patchAssistantConfig(cardId, { enabled: next })
    } catch (err) {
      updateData('aiAssistanceEnabled', active)
      notify.error(err instanceof Error ? err.message : 'Could not update AI Assistance.')
    } finally {
      setConfigBusy(false)
    }
  }

  const startCheckout = async () => {
    if (!cardId || isLocalTempId(cardId)) {
      notify.error('Save this card first, then start AI Assistance.')
      return
    }
    try {
      const successPath = buildIntegrationSettingsPath('/vcards/edit', {
        cardId,
        query: { aiAssistance: 'success' },
      })
      const cancelPath = buildIntegrationSettingsPath('/vcards/edit', {
        cardId,
        query: { aiAssistance: 'cancel' },
      })
      const result = await createAiCheckout({ profileId: cardId, successPath, cancelPath }).unwrap()
      if (result.url) {
        window.location.href = result.url
        return
      }
      notify.error('Stripe checkout could not be started.')
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Could not start Stripe checkout.')
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <p className="text-[.8125rem] leading-relaxed font-semibold text-slate-500">
        AI Assistance talks with guests on this public vCard. Unlock the premium add-on, pay with Stripe, then
        optionally train with documents. A default assistant format is ready even if you skip training.
      </p>

      {!canUseAiAssistance ? (
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/80 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="flex items-center gap-2 text-sm font-black text-amber-900 dark:text-amber-100">
            <Crown className="h-4 w-4 shrink-0" /> Premium add-on
          </p>
          <p className="mt-1 text-[.75rem] font-semibold text-amber-800/90 dark:text-amber-100/80">
            Unlock AI Assistance for an extra{' '}
            <span className="font-black text-amber-950 dark:text-white">${AI_ASSISTANCE_ADDON_PRICE_USD} / month</span>,
            then activate it here for this card.
          </p>
          <button
            type="button"
            onClick={() => setShowUpgrade(true)}
            className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-[.6875rem] font-black tracking-wider text-white uppercase hover:bg-amber-700"
          >
            <Crown className="h-3.5 w-3.5" /> Start
          </button>
        </div>
      ) : null}

      <div className="rounded-2xl border border-violet-200/70 bg-linear-to-br from-violet-50/80 via-white to-indigo-50/40 p-5 dark:border-violet-500/25 dark:from-violet-500/10 dark:via-[#0b0f19] dark:to-indigo-500/5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
              <Bot className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-black text-slate-900 dark:text-white">AI Assistance</p>
              <p className="mt-0.5 text-[.75rem] font-semibold text-slate-500">
                {!canUseAiAssistance
                  ? `Locked — start for $${AI_ASSISTANCE_ADDON_PRICE_USD}/mo to activate on this card`
                  : active
                    ? 'Active — guests can talk to your assistant on this card'
                    : 'Inactive — turn on so guests can chat with your assistant'}
              </p>
              {lastTrain && canUseAiAssistance ? (
                <p className="mt-1 truncate text-[.6875rem] font-semibold text-violet-600 dark:text-violet-300">
                  Last train: {lastTrain}
                </p>
              ) : null}
            </div>
          </div>
          {!canUseAiAssistance ? (
            <button
              type="button"
              onClick={() => setShowUpgrade(true)}
              className="inline-flex items-center justify-center gap-1.5 self-start rounded-full bg-amber-600 px-4 py-2 text-[.6875rem] font-black tracking-wider text-white uppercase hover:bg-amber-700 sm:self-center"
            >
              <Crown className="h-3.5 w-3.5" /> Start
            </button>
          ) : (
            <button
              type="button"
              disabled={configBusy}
              onClick={() => void toggleAssistant()}
              className={cn(
                'relative inline-flex h-8 w-14 shrink-0 items-center self-start rounded-full transition-colors sm:self-center',
                active ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
              )}
              title={active ? 'Deactivate AI Assistance' : 'Activate AI Assistance'}
            >
              <span
                className={cn(
                  'inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform',
                  active ? 'translate-x-6.5' : 'translate-x-1'
                )}
              />
            </button>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={!canUseAiAssistance || !active || !cardId || isLocalTempId(cardId)}
            onClick={() => {
              setPostPayTrain(false)
              setShowTrain(true)
            }}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-3 text-[.6875rem] font-black tracking-wider uppercase',
              canUseAiAssistance && active && cardId && !isLocalTempId(cardId)
                ? 'bg-violet-600 text-white hover:bg-violet-700'
                : 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-white/5'
            )}
          >
            <Sparkles className="h-3.5 w-3.5" /> Train with docs / business brief
          </button>
        </div>

        <div className="mt-5 border-t border-violet-200/60 pt-4 dark:border-violet-500/20">
          <p className="text-[.6875rem] font-black tracking-wider text-slate-400 uppercase">Knowledge sources</p>
          {!canUseAiAssistance ? (
            <p className="mt-2 text-xs font-semibold text-slate-500">
              Training unlocks after the AI Assistance add-on is paid and active.
            </p>
          ) : loadingKnowledge ? (
            <p className="mt-2 text-xs font-semibold text-slate-500">Loading training history…</p>
          ) : knowledge.length ? (
            <ul className="mt-2 space-y-2">
              {knowledge.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 text-xs font-semibold">
                  <span className="min-w-0 truncate text-slate-700 dark:text-slate-200">{item.name}</span>
                  <button
                    type="button"
                    className="shrink-0 text-rose-600 hover:underline"
                    onClick={async () => {
                      if (!cardId) return
                      try {
                        await deleteAssistantKnowledge(cardId, item.id)
                        setKnowledge((current) => current.filter((entry) => entry.id !== item.id))
                      } catch (err) {
                        notify.error(err instanceof Error ? err.message : 'Could not delete this source.')
                      }
                    }}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs font-semibold text-slate-500">
              No extra training yet — default assistant format is ready.
            </p>
          )}
        </div>
      </div>

      <div className="space-y-2 rounded-2xl border border-slate-200/80 p-4 dark:border-white/10">
        <p className="text-[.6875rem] font-black tracking-wider text-slate-400 uppercase">How it works</p>
        <ol className="list-decimal space-y-1.5 pl-4 text-[.75rem] font-semibold text-slate-600 dark:text-slate-300">
          <li>
            Tap <span className="font-black text-slate-900 dark:text-white">Start</span> and confirm the{' '}
            <span className="font-black text-slate-900 dark:text-white">${AI_ASSISTANCE_ADDON_PRICE_USD}/month</span>{' '}
            add-on.
          </li>
          <li>Complete Stripe checkout.</li>
          <li>AI Assistance unlocks and activates on this card automatically.</li>
          <li>Optionally upload instructions or skip — default format is already ready.</li>
        </ol>
      </div>

      <AiAgentTrainModal
        open={showTrain}
        onClose={() => {
          setShowTrain(false)
          setPostPayTrain(false)
        }}
        profileId={cardId ?? ''}
        allowSkip={postPayTrain}
        title={postPayTrain ? 'Optional AI training' : 'Train AI Assistance'}
        subtitle={
          postPayTrain
            ? 'Add documents or a business brief so guests get better answers — or skip and use the default format.'
            : 'Upload docs or describe your business — the assistant reads this and uses it when talking to guests.'
        }
        onTrained={(summary) => {
          setLastTrain(summary)
          void refreshTraining()
        }}
      />

      <Modal
        open={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        labelledBy="ai-assistance-upgrade-title"
        describedBy="ai-assistance-upgrade-description"
        className="max-w-md p-6"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
          <Crown className="h-6 w-6" />
        </div>
        <h2 id="ai-assistance-upgrade-title" className="text-center text-xl font-bold text-slate-950 dark:text-white">
          {AI_ASSISTANCE_LOCKED_TITLE}
        </h2>
        <p
          id="ai-assistance-upgrade-description"
          className="mt-2 text-center text-sm leading-6 font-medium text-slate-600 dark:text-slate-300"
        >
          {aiAssistanceLockedMessage()}
        </p>
        <p className="mt-4 text-center text-3xl font-black tracking-tight text-slate-950 dark:text-white">
          ${AI_ASSISTANCE_ADDON_PRICE_USD}
          <span className="ml-1 text-sm font-semibold text-slate-500">/ month</span>
        </p>
        <p className="mt-2 text-center text-xs font-semibold text-slate-500">
          Do you want to continue to Stripe checkout?
        </p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={() => setShowUpgrade(false)}
            className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200"
          >
            Not now
          </button>
          <button
            type="button"
            disabled={checkoutBusy}
            onClick={() => void startCheckout()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-600 py-3 text-sm font-black text-white hover:bg-amber-700 disabled:opacity-60"
          >
            {checkoutBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Opening…
              </>
            ) : (
              <>
                <Crown className="h-4 w-4" /> Continue to pay
              </>
            )}
          </button>
        </div>
      </Modal>
    </div>
  )
}

type TabSettingProps = {
  basePath: EditorBasePath
  settingsTab?: SettingsTabId
  cardId?: string
}

export function TabSetting({ basePath, settingsTab = 'general', cardId }: TabSettingProps) {
  const { vCardData, updateData, cardId: contextCardId, isCreateMode } = useVCard()
  const { isCorporateBackOffice } = useOwnerMode()
  const display = getDisplaySettingsFromVCard(vCardData)
  const displayRef = useRef(display)
  useEffect(() => {
    displayRef.current = display
  }, [display])
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const { isActive: isTourActive, editorAssist, currentStep, startTour } = useDashboardTour()
  const { showAgent } = useCreateAgentUi()

  const activeTab = isTourActive && currentStep?.id && editorAssist.settingsTab ? editorAssist.settingsTab : settingsTab
  const sidebarActiveId = activeTab === 'ai-assistance' ? 'integration' : activeTab

  const patchDisplay = (next: VCardDisplaySettings) => updateData('displaySettings', next)

  const patchField = (key: string, patch: Partial<DisplayFieldConfig>) => {
    let next = patchDisplayField(displayRef.current, key, patch)
    // Share Btn is the legacy twin of Share — keep colors/visibility in sync so
    // mergeDisplayFieldConfigs and public/preview chrome update at runtime.
    if (key === 'Share') {
      const shareSync: Partial<DisplayFieldConfig> = {}
      if ('visible' in patch) shareSync.visible = patch.visible
      if ('textColor' in patch) shareSync.textColor = patch.textColor
      if ('backgroundColor' in patch) shareSync.backgroundColor = patch.backgroundColor
      if ('iconColor' in patch) shareSync.iconColor = patch.iconColor
      if ('light' in patch) shareSync.light = patch.light
      if ('dark' in patch) shareSync.dark = patch.dark
      if (Object.keys(shareSync).length > 0) {
        next = patchDisplayField(next, 'Share Btn', shareSync)
      }
    }
    displayRef.current = next
    patchDisplay(next)
  }

  const categoryKeys = CATEGORY_FIELDS[activeTab] ?? []
  const categoryAllEnabled =
    categoryKeys.length > 0 && categoryKeys.every((key) => display.fields[key]?.visible !== false)
  const contentTourId = settingContentTourIds[activeTab]

  const profileTemplate = (vCardData.appearance?.profileTemplate ?? 'v2') as 'v1' | 'v2' | 'v3'
  const resolvedThemeConfig = resolveCardThemeConfig(
    vCardData.themeConfig ?? getDefaultThemeConfig(profileTemplate),
    profileTemplate
  )
  // Same light/dark primary + secondary the public card CSS uses — keep pickers in sync.
  const { primary: themeDefaults, secondary: secondaryThemeDefaults } = fieldThemeDefaultsFromThemeConfig(
    resolvedThemeConfig,
    vCardData.theme,
    profileTemplate
  )
  const settingsProfileId =
    (cardId || contextCardId) && !isLocalTempId(cardId || contextCardId || '') && !isCreateMode
      ? cardId || contextCardId || undefined
      : undefined

  // Template Settings → Button type Primary remaps secondary-role CTAs (Save Contact, Share,
  // My Info Call/Text/Email…) to the primary Global Color fill — pickers must match.
  const buttonType = vCardData.appearance?.buttonType
  const secondaryPickerDefaults = buttonType === 'primary' ? themeDefaults : secondaryThemeDefaults

  const fieldThemeDefaultsFor = (key: string) => {
    if (isSecondaryBgDisplayField(key)) return secondaryPickerDefaults
    if (isPrimaryBgDisplayField(key)) return themeDefaults
    return themeDefaults
  }

  const renderFieldCards = (
    keys: readonly string[],
    options: { showTextCol?: boolean; showBgCol?: boolean; iconColLabel?: string; showInput?: boolean }
  ) =>
    keys.map((key) => (
      <FieldCard
        key={key}
        title={key}
        config={display.fields[key] ?? { visible: true }}
        onPatch={(patch) => patchField(key, patch)}
        themeDefaults={fieldThemeDefaultsFor(key)}
        {...options}
      />
    ))

  const visibleSettingTabs = settingTabs

  const renderContent = () => {
    switch (activeTab) {
      case 'info':
        return (
          <>
            <ColorLockFieldset className="md:col-span-2">
              <MyInfoPopupColorsCard
                popup={display.fields[MY_INFO_POPUP_FIELD] ?? { visible: true }}
                rows={display.fields[MY_INFO_POPUP_ROWS_FIELD] ?? { visible: true }}
                onPatchPopup={(patch) => patchField(MY_INFO_POPUP_FIELD, patch)}
                onPatchRows={(patch) => patchField(MY_INFO_POPUP_ROWS_FIELD, patch)}
                themeDefaults={themeDefaults}
              />
            </ColorLockFieldset>
            {renderFieldCards(MY_INFO_FIELDS, { showTextCol: true, showBgCol: true })}
          </>
        )
      case 'social':
        return renderFieldCards(SOCIAL_LINK_FIELDS, { showTextCol: true, showBgCol: true })
      case 'icons':
        return renderFieldCards(ICON_FIELDS, { iconColLabel: '@Color: MyInfo Icon' })
      case 'general':
        return (
          <>
            <ColorLockFieldset className="md:col-span-2">
              <div className="md:col-span-2">
                <TopNavBarStylePanel
                  themeConfig={resolvedThemeConfig}
                  onThemeConfigChange={(next) => updateData('themeConfig', next)}
                />
                <BannerStylePanel
                  themeConfig={resolvedThemeConfig}
                  onThemeConfigChange={(next) => updateData('themeConfig', next)}
                  profileId={settingsProfileId}
                />
              </div>
            </ColorLockFieldset>
            {renderFieldCards(GENERAL_SETTINGS_FIELDS, { showTextCol: true, showBgCol: true })}
          </>
        )
      case 'content-cards':
        return (
          <ColorLockFieldset>
            <ContentCardStylePanel
              themeConfig={resolvedThemeConfig}
              onThemeConfigChange={(next) => updateData('themeConfig', next)}
            />
          </ColorLockFieldset>
        )
      case 'about-style':
        return (
          <ColorLockFieldset>
            <AboutScreenStylePanel
              themeConfig={resolvedThemeConfig}
              onThemeConfigChange={(next) => updateData('themeConfig', next)}
            />
          </ColorLockFieldset>
        )
      case 'reviews-style':
        return (
          <ColorLockFieldset>
            <ReviewCardStylePanel
              themeConfig={resolvedThemeConfig}
              onThemeConfigChange={(next) => updateData('themeConfig', next)}
            />
          </ColorLockFieldset>
        )
      case 'faq-style':
        return (
          <ColorLockFieldset>
            <FaqItemStylePanel
              themeConfig={resolvedThemeConfig}
              onThemeConfigChange={(next) => updateData('themeConfig', next)}
            />
          </ColorLockFieldset>
        )
      case 'my-info-buttons':
        return renderFieldCards(MY_INFO_ACTION_FIELDS, { showTextCol: true, showBgCol: true })
      case 'notes-popup':
        return (
          <ColorLockFieldset>
            <PopupColorSettingsCard
              title="Notes popup colors"
              description="Colors of the Notepad / Guestbook popup on the public card: title, description, labels, inputs and button, for light and dark mode. Leave as is to keep the notepad look."
              pickers={NOTES_POPUP_PICKERS}
              fields={display.fields}
              onPatch={patchField}
            />
          </ColorLockFieldset>
        )
      case 'home': {
        // Exact public-card identity tokens (--vbiz-home-heading / --vbiz-home-description).
        const homeIdentityDefaults = homePageIdentityDefaultsFromThemeConfig(resolvedThemeConfig)
        return HOME_PAGE_FIELDS.map((key) => {
          const isColorField = HOME_PAGE_COLOR_FIELDS.has(key)
          const isHeading = key === 'Home Heading Color'
          const isDescription = key === 'Home Description Color'
          const isHeader = key === 'vCard Header Color'
          const isHeadingDesc = isHeading || isDescription
          const showInput = HOME_PAGE_URL_FIELDS.has(key)
          const homeColorDefaults = isHeading
            ? homeIdentityDefaults.heading
            : isDescription
              ? homeIdentityDefaults.description
              : isHeader
                ? homeIdentityDefaults.header
                : themeDefaults
          return (
            <FieldCard
              key={key}
              title={key}
              config={display.fields[key] ?? { visible: true }}
              onPatch={(patch) => patchField(key, patch)}
              themeDefaults={homeColorDefaults}
              showInput={showInput}
              showTextCol={isColorField}
              showBgCol={false}
              toggleLabel={
                showInput
                  ? 'Visibility and media URL'
                  : isHeadingDesc || isHeader
                    ? 'Light/dark text color matching the public home name / description'
                    : 'Visibility only'
              }
            />
          )
        })
      }
      case 'template':
        return <TemplateDesigner />
      case 'integration':
      case 'ai-assistance':
        return <CardIntegrationsPanel />
      case 'seo':
        return <CardSeoPanel />
      case 'history':
        return <CardChangeHistoryPanel cardId={cardId} />
      default:
        return null
    }
  }

  const headerSubtitle =
    activeTab === 'seo'
      ? 'Per-card SEO metadata for this public profile.'
      : activeTab === 'history'
        ? 'Who changed this card, from which device, and what they changed. Restore is available for 72 hours.'
        : activeTab === 'integration' || activeTab === 'ai-assistance'
          ? 'Connect Canva and manage AI Assistance for this card.'
          : activeTab === 'template'
            ? 'Choose the public card layout. Tab order and visibility are set from Add Tabs.'
            : activeTab === 'content-cards'
              ? 'Style shared content cards (services, blogs, and similar sections).'
              : activeTab === 'about-style'
                ? 'About Tabs Settings. Banner, title, label, description, feature image, and the text on that tab update the builder preview and the public card as you change them. Light and dark are saved separately.'
                : activeTab === 'reviews-style'
                  ? 'Style review cards, stars, and user chrome for light and dark mode.'
                  : activeTab === 'faq-style'
                    ? 'Style FAQ question and answer surfaces for light and dark mode.'
                    : activeTab === 'my-info-buttons'
                      ? 'Style the public My Info Call, Text, and Email buttons. Defaults match Template Theme Colors (Secondary, or Primary when Button type is Primary) until you override a color.'
                      : 'Configure how elements are displayed on your vCard. Changes take effect automatically.'

  const showEnableAll = !TABS_WITHOUT_ENABLE_ALL.has(activeTab)
  // Corporate colors: a team member card takes every color from the owner card (admins too).
  const colorsLockedForCard = isCorporateMemberEditorCard(vCardData)
  const corporateOwnerCard = !colorsLockedForCard && isCorporateBackOffice

  return (
    <CorporateColorLockProvider locked={colorsLockedForCard}>
      <div className="animate-in fade-in mx-auto flex h-full w-full max-w-7xl flex-col pb-12 duration-500">
        <div className="relative flex min-h-212.5 w-full flex-col overflow-hidden rounded-[2.5rem] border border-black/10 bg-slate-100/80 shadow-sm backdrop-blur-2xl md:flex-row md:overflow-visible dark:border-white/10 dark:bg-[#0b0f19]/80">
          {/* Subtle inner top highlight */}
          <div className="absolute inset-x-0 top-0 z-20 h-0.5 bg-linear-to-r from-transparent via-white/20 to-transparent" />

          {/* Left Sidebar for Settings */}
          <div
            className={cn(
              'z-10 flex shrink-0 flex-col gap-2 border-b border-black/5 bg-transparent transition-all duration-300 md:sticky md:top-4 md:self-start md:border-r md:border-b-0 dark:border-white/5',
              isSidebarCollapsed ? 'w-full p-2 md:w-22.5 md:p-4' : 'w-full p-8 md:w-75'
            )}
          >
            <div
              className={cn(
                'mb-6 flex items-center transition-all duration-300',
                isSidebarCollapsed ? 'justify-center gap-0' : 'gap-4'
              )}
            >
              <div className="bg-primary-50 dark:bg-primary-500/10 border-primary-100 dark:border-primary-500/20 flex h-12 w-12 shrink-0 items-center justify-center rounded-[1.125rem] border shadow-sm">
                <Settings2 className="text-primary-600 dark:text-primary-400 h-6 w-6" />
              </div>
              <h2
                className={cn(
                  'text-[1.125rem] leading-tight font-black whitespace-nowrap text-slate-900 transition-all duration-300 dark:text-white',
                  isSidebarCollapsed ? 'hidden' : 'opacity-100'
                )}
              >
                Card Settings
              </h2>
            </div>

            <div
              className={cn(
                'mt-4 mb-3 flex items-center px-2',
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              )}
            >
              <h3
                className={cn(
                  'text-[.6875rem] font-black tracking-widest whitespace-nowrap text-slate-500 uppercase transition-all duration-300 dark:text-slate-400',
                  isSidebarCollapsed ? 'hidden' : 'opacity-100'
                )}
              >
                Configuration
              </h3>
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                className="hidden shrink-0 cursor-pointer rounded-xl p-1.5 text-slate-500 transition-colors hover:bg-black/5 md:flex dark:hover:bg-white/5"
                aria-label={isSidebarCollapsed ? 'Expand settings sidebar' : 'Collapse settings sidebar'}
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>

            {visibleSettingTabs.map((tab) => (
              <Link
                key={tab.id}
                href={buildEditorSettingsPath(basePath, tab.id as SettingsTabId, cardId)}
                prefetch={false}
                onClick={(event) => {
                  if (event.defaultPrevented) return
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                  event.preventDefault()
                  pushEditorPath(buildEditorSettingsPath(basePath, tab.id as SettingsTabId, cardId))
                }}
                data-tour-id={settingTabTourIds[tab.id]}
                className={cn(
                  'group relative flex w-full items-center overflow-hidden rounded-[1.25rem] px-5 py-4 text-left text-[.8438rem] font-bold transition-all duration-300',
                  sidebarActiveId === tab.id
                    ? 'bg-primary-600 border-primary-500/50 dark:bg-primary-500/15 dark:text-primary-400 dark:border-primary-500/30 my-1 scale-[1.02] border text-white shadow-sm'
                    : 'border border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200',
                  isSidebarCollapsed ? 'justify-center px-0' : 'gap-3.5'
                )}
                title={tab.label}
              >
                <tab.icon
                  className={cn(
                    'h-4.5 w-4.5 shrink-0',
                    sidebarActiveId === tab.id ? 'dark:text-primary-400 text-white' : 'text-slate-500'
                  )}
                />
                <span
                  className={cn(
                    'truncate whitespace-nowrap transition-all duration-300',
                    isSidebarCollapsed ? 'w-0 opacity-0 md:hidden' : 'opacity-100'
                  )}
                >
                  {tab.label}
                </span>
              </Link>
            ))}

            {!isTourActive && !showAgent ? (
              <button
                type="button"
                onClick={() => startTour('create_card')}
                title="Take a tour"
                className={cn(
                  'group relative mt-1 flex w-full items-center overflow-hidden rounded-[1.25rem] border border-transparent px-5 py-4 text-left text-[.8438rem] font-bold text-slate-600 transition-all duration-300 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200',
                  isSidebarCollapsed ? 'justify-center px-0' : 'gap-3.5'
                )}
              >
                <Compass className="h-4.5 w-4.5 shrink-0 text-slate-500" />
                <span
                  className={cn(
                    'truncate whitespace-nowrap transition-all duration-300',
                    isSidebarCollapsed ? 'w-0 opacity-0 md:hidden' : 'opacity-100'
                  )}
                >
                  Take a tour
                </span>
              </button>
            ) : null}
          </div>

          {/* Right Content Area */}
          <div className="relative z-0 flex flex-1 flex-col bg-transparent pb-10">
            <div className="bg-primary-500/5 pointer-events-none absolute top-0 right-0 h-125 w-125 rounded-full blur-[9.375rem]" />

            <div id={contentTourId} data-tour-id={contentTourId} className="relative z-10 flex min-h-0 flex-1 flex-col">
              {/* Section header */}
              <div className="relative z-10 flex shrink-0 flex-col justify-between gap-6 p-4 sm:p-8 md:flex-row md:items-start md:p-10">
                <div className="relative z-10 max-w-xl">
                  <h2 className="mb-2 text-2xl font-black text-slate-900 dark:text-white">
                    {settingTabs.find((t) => t.id === sidebarActiveId)?.label}
                  </h2>
                  <p className="text-[.875rem] leading-relaxed font-medium text-slate-500 dark:text-slate-400">
                    {headerSubtitle}
                  </p>
                </div>
                {showEnableAll && (
                  <div className="relative z-10 flex flex-wrap items-center gap-3 self-start">
                    <div className="flex items-center gap-4 rounded-3xl border border-slate-200 bg-white px-6 py-4 shadow-sm dark:border-white/5 dark:bg-[#070a13]">
                      <span className="text-[.8125rem] font-bold text-slate-900 dark:text-white">Enable All</span>
                      <Toggle
                        checked={activeTab === 'info' ? display.globalEnabled : categoryAllEnabled}
                        onChange={(enabled) => {
                          if (activeTab === 'info') {
                            patchDisplay(
                              setCategoryEnableAll({ ...display, globalEnabled: enabled }, MY_INFO_FIELDS, enabled)
                            )
                            return
                          }
                          const keys = CATEGORY_FIELDS[activeTab]
                          if (!keys) return
                          patchDisplay(setCategoryEnableAll(display, keys, enabled))
                        }}
                      />
                    </div>
                    {CATEGORY_FIELDS[activeTab]?.length ? (
                      <button
                        type="button"
                        onClick={() => {
                          const keys = CATEGORY_FIELDS[activeTab]
                          if (!keys) return
                          patchDisplay(setCategoryResetColors(display, keys))
                          notify.info(
                            activeTab === 'home'
                              ? 'Home colors reset — heading/description use global brand defaults (dark: white + primary; light: secondary + primary).'
                              : 'Colors reset to global Primary / Secondary / Accent.'
                          )
                        }}
                        className="inline-flex items-center gap-2 rounded-3xl border border-slate-200 bg-white px-5 py-4 text-[.8125rem] font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-50 dark:border-white/5 dark:bg-[#070a13] dark:text-white dark:hover:bg-white/5"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Reset colors
                      </button>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Scrollable Grid */}
              <div className="relative z-10 flex-1 px-4 pb-32 sm:px-8 md:px-10">
                <div
                  className={cn(
                    'animate-in fade-in slide-in-from-bottom-8 fill-mode-both duration-700',
                    activeTab === 'template' || activeTab === 'integration' || activeTab === 'ai-assistance'
                      ? ''
                      : activeTab === 'content-cards' ||
                          activeTab === 'about-style' ||
                          activeTab === 'reviews-style' ||
                          activeTab === 'faq-style'
                        ? 'mx-auto flex w-full max-w-4xl flex-col gap-4'
                        : FIELD_CARD_TABS.has(activeTab)
                          ? 'mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 md:grid-cols-2'
                          : 'mx-auto flex w-full max-w-4xl flex-col gap-4'
                  )}
                >
                  {COLOR_NOTICE_TABS.has(activeTab) ? (
                    <div className={FIELD_CARD_TABS.has(activeTab) ? 'md:col-span-2' : ''}>
                      <CorporateColorNotice owner={corporateOwnerCard} />
                    </div>
                  ) : null}
                  {renderContent()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </CorporateColorLockProvider>
  )
}
