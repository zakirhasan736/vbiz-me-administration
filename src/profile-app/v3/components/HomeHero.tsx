'use client'

import { SkeletonMediaShell, useMediaLoadState } from '@/components/media/SkeletonMedia'
import { useTranslation } from '@/lib/i18n/translationData'
import {
  parseProfileMediaFrame,
  profileFrameDesktopHeight,
  profileFramePhoneAspect,
  profileMediaFitStyle,
  type ProfileMediaFrame,
} from '@/lib/media/profileMediaFrame'
import { encodeMediaUrl, isVideoUrl } from '@/lib/mediaUrl'
import { resolveWallpaperConfig } from '@/lib/theme/wallpaper'
import {
  displayIconChromeStyle,
  displaySocialChromeStyle,
  mergeDisplayFieldConfigs,
  primaryChromeDefaultsForMode,
  secondaryChromeDefaultsForMode,
} from '@/lib/vcardDisplaySettings'
import { CustomVideoPlayer } from '@/profile-app/components/CustomVideoPlayer'
import { GameIdsRail } from '@/profile-app/components/GameIdsRail'
import { IconHoverTooltip } from '@/profile-app/components/IconHoverTooltip'
import { ProfileActionButtons } from '@/profile-app/components/ProfileActionButtons'
import { ProfileWallpaperContent } from '@/profile-app/components/ProfileWallpaperContent'
import { SelectedLanguageMark } from '@/profile-app/components/SelectedLanguageMark'
import { RumbleIcon, WhatsAppIcon } from '@/profile-app/components/socialBrandIcons'
import {
  HOME_ACTION_XS,
  HOME_ACTION_XS_ICON,
  HOME_ACTION_XS_LABEL,
  HOME_ACTION_XS_LABELED,
} from '@/profile-app/lib/homeActionButtonClasses'
import { resolveHomeIdentityColors } from '@/profile-app/lib/homeIdentityColors'
import { useProfileDisplay } from '@/profile-app/lib/profileDisplayContext'
import { openVbizmeCrm, openVbizmeLogin } from '@/profile-app/lib/profileExternalLinks'
import {
  buildBentoContactItems,
  formatHomeLicenseLine,
  formatProfileViewCount,
  resolveGlobalProfession,
} from '@/profile-app/lib/profileHomeData'
import {
  filterSocialItemsWithLinks,
  onTrackedSocialClick,
  resolveSocialLinkHref,
} from '@/profile-app/lib/profileSocialLinks'
import { resolveProfileAvatarSrc } from '@/profile-app/profilePublicProps'
import { useProfileTheme } from '@/profile-app/providers/ProfileThemeProvider'
import {
  Bell,
  CalendarDays,
  CreditCard,
  Eye,
  Facebook,
  FileText,
  Globe,
  Instagram,
  Linkedin,
  Moon,
  Share2,
  Sun,
  Youtube,
  type LucideIcon,
} from 'lucide-react'
import Image from 'next/image'
import React, { useMemo } from 'react'

const HOME_ICON_SIZE = 22

const XIcon = ({ size = HOME_ICON_SIZE }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 22.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
)

const TikTokIcon = ({ size = HOME_ICON_SIZE }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.14-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.24-2.61 1.05-5.26 3.23-6.6 1.46-.91 3.25-1.29 4.96-1v4.21c-.81-.19-1.7-.17-2.48.24-.95.49-1.64 1.41-1.79 2.49-.16 1.13.25 2.31 1.05 3.12.8.84 2.05 1.25 3.21 1.12 1.58-.16 2.87-1.42 3.15-3 .06-.41.07-.82.06-1.24-.03-6.09-.03-12.18-.03-18.27Z" />
  </svg>
)

type V3SocialItem = {
  label: string
  title: string
  icon: LucideIcon | ((props: { size?: number }) => React.ReactElement)
  isSvg?: boolean
}

const V3_SOCIAL_ITEMS: V3SocialItem[] = [
  { label: 'Twitter', title: 'X', icon: XIcon, isSvg: true },
  { label: 'FaceBook', title: 'Facebook', icon: Facebook },
  { label: 'Instagram', title: 'Instagram', icon: Instagram },
  { label: 'LinkedIn', title: 'LinkedIn', icon: Linkedin },
  { label: 'Whatsapp', title: 'WhatsApp', icon: WhatsAppIcon, isSvg: true },
  { label: 'TikTok', title: 'TikTok', icon: TikTokIcon, isSvg: true },
  { label: 'Youtube', title: 'YouTube', icon: Youtube },
  { label: 'Pinterest', title: 'Pinterest', icon: Globe },
  { label: 'Rumble', title: 'Rumble', icon: RumbleIcon, isSvg: true },
  { label: 'Truth', title: 'Truth Social', icon: Globe },
  { label: 'Website', title: 'Website', icon: Globe },
]

function ProfileMedia({
  src,
  alt,
  className,
  mediaFrame,
}: {
  src: string
  alt: string
  className?: string
  mediaFrame?: ProfileMediaFrame | null
}) {
  const encoded = encodeMediaUrl(src)
  const { loaded, markLoaded, markError } = useMediaLoadState(encoded)
  const fit = mediaFrame ? profileMediaFitStyle(mediaFrame) : null
  if (!encoded) {
    return <div className={`bg-zinc-200 dark:bg-zinc-800 ${className || ''}`} aria-label={alt || 'No profile media'} />
  }
  if (isVideoUrl(encoded)) {
    return (
      <CustomVideoPlayer
        src={encoded}
        imageAlt={alt}
        controlsMode="owner"
        showSeekBar={false}
        className={className}
        mediaFrame={mediaFrame}
      />
    )
  }
  return (
    <SkeletonMediaShell loading={!loaded} label="Loading profile photo" className="absolute inset-0 h-full w-full">
      <Image
        src={encoded}
        alt={alt}
        fill
        priority
        sizes="(max-width: 767px) 60vw, 300px"
        className={
          fit
            ? `${className || 'h-full w-full object-cover'} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`
            : `${className || 'h-full w-full object-cover'} object-top transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`
        }
        style={fit ?? { objectPosition: 'top' }}
        onLoadingComplete={markLoaded}
        onError={markError}
      />
    </SkeletonMediaShell>
  )
}

export const HomeHero: React.FC<{
  theme?: string
  onAction?: (action: string) => void
  toggleTheme?: () => void
}> = ({ theme, onAction, toggleTheme }) => {
  const { t } = useTranslation()
  const {
    personal,
    social,
    isVisible,
    field,
    homeMedia,
    socialHref,
    profileViews,
    actionButtons,
    cardOwnerId,
    cardSlug,
    embedded,
    design,
    extraFields,
  } = useProfileDisplay()

  /**
   * The editor phone preview is ~420px wide inside a desktop viewport, so `md:` would
   * select the two-column desktop hero and squeeze it. Keep the phone layout there.
   */
  const compact = embedded

  const introSrc = homeMedia.introVideo || undefined
  const profileSrc = useMemo(
    () => resolveProfileAvatarSrc(homeMedia.profileMedia, introSrc),
    [homeMedia.profileMedia, introSrc]
  )
  const profileTheme = useProfileTheme()
  const wallpaper = resolveWallpaperConfig(profileTheme?.themeConfig, homeMedia.bgMedia)
  const coverMediaUrl = encodeMediaUrl(homeMedia.bgMedia || '')
  const coverIsVideo = wallpaper.style === 'video' || isVideoUrl(homeMedia.bgMedia || '')
  const coverMediaFrame = field('Background Video/Image').mediaFrame
  const profileIsVideo = Boolean(profileSrc) && isVideoUrl(profileSrc)
  const avatarFrame = parseProfileMediaFrame(field('Profile Image/Video').mediaFrame)
  const avatarHeightAdjusted = avatarFrame.height !== 1
  const showName = isVisible('MyInfo section Name') && Boolean(personal.fullName?.trim())
  const showShare = isVisible('Share Btn') || isVisible('Share')
  const showCrm = isVisible('CRM')
  const mode = (theme === 'dark' ? 'dark' : 'light') as 'light' | 'dark'
  const brandTheme = {
    primaryColor: design?.primaryColor,
    secondaryColor: design?.secondaryColor,
    accentColor: design?.accentColor,
  }
  const iconDefaults = secondaryChromeDefaultsForMode(brandTheme, mode, design?.profileTemplate)
  const socialDefaults = primaryChromeDefaultsForMode(brandTheme, mode, design?.profileTemplate)
  const chromeOpts = {
    buttonStyle: design?.buttonStyle,
    outlineCompanion: design?.secondaryColor,
  }
  const shareChrome = displayIconChromeStyle(
    mergeDisplayFieldConfigs(field('Share'), field('Share Btn')),
    mode,
    iconDefaults,
    chromeOpts
  )
  const crmChrome = displayIconChromeStyle(field('CRM'), mode, iconDefaults, chromeOpts)
  const languageChrome = displayIconChromeStyle(field('Language'), mode, iconDefaults, chromeOpts)
  const websiteChrome = displayIconChromeStyle(field('Website'), mode, iconDefaults, chromeOpts)
  const viewsChrome = displayIconChromeStyle(field('Vcard View Counter'), mode, iconDefaults, chromeOpts)
  const notificationsChrome = displayIconChromeStyle(field('Notifications'), mode, iconDefaults, chromeOpts)
  const notepadChrome = displayIconChromeStyle(field('Notepad'), mode, iconDefaults, chromeOpts)
  const oneOnOneChrome = displayIconChromeStyle(field('1-on-1'), mode, iconDefaults, chromeOpts)
  const themeToggleChrome = displayIconChromeStyle(field('Theme Toggle'), mode, iconDefaults, chromeOpts)
  const showNotifications = isVisible('Notifications')
  const showNotepad = isVisible('Notepad')
  const showOneOnOne = isVisible('1-on-1')
  const showThemeToggle = isVisible('Theme Toggle')

  const designationLine = resolveGlobalProfession(personal, isVisible)
  const licenseLine = formatHomeLicenseLine(extraFields)
  const identityColors = resolveHomeIdentityColors({
    mode,
    nameField: field('MyInfo section Name'),
    professionField: field('MyInfo Profession'),
    designationField: field('MyInfo Designation'),
    headingField: field('Home Heading Color'),
    descriptionField: field('Home Description Color'),
    headerField: field('vCard Header Color'),
  })

  const contactItems = useMemo(
    () =>
      buildBentoContactItems(personal, isVisible, field).map((item) =>
        item.label === 'Phone' || item.label === 'Website' ? { ...item, colSpan: 2 as const } : item
      ),
    [personal, isVisible, field]
  )

  const websiteHref = useMemo(() => resolveSocialLinkHref('Website', socialHref).trim(), [socialHref])

  const visibleSocials = useMemo(
    () =>
      filterSocialItemsWithLinks(V3_SOCIAL_ITEMS, socialHref, personal.whatsapp, isVisible).filter(
        (item) => item.label !== 'Website'
      ),
    [socialHref, personal.whatsapp, isVisible]
  )
  const hasGameIds = Boolean(social.games && Object.values(social.games).some((v) => v?.trim()))
  const showSocialRail = visibleSocials.length > 0 || hasGameIds

  // Home rails + action chips stay 40px (h-10) — never scale up to 48px.
  const socialMobileBtnClass =
    'vbiz-social vbiz-social-rail flex h-10 w-10 items-center justify-center rounded-full text-[14px] font-black shadow-md transition-all duration-300 active:scale-95 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-[1.12] [@media(hover:hover)_and_(pointer:fine)]:hover:shadow-[0_0_18px_rgba(238,214,119,0.85)]'
  const socialDesktopBtnClass =
    'vbiz-social vbiz-social-rail flex h-10 w-10 items-center justify-center shadow-xl transition-all duration-300 [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-1 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110'

  const viewCountLabel = formatProfileViewCount(actionButtons?.view_counter?.count ?? profileViews)

  /** Right-side utility rail — 40px, matches left social rail. */
  const railButtonClass =
    'vbiz-icon-btn flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-2 shadow-lg transition-all duration-300 active:scale-95 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110'
  const midActionBtnClass = `vbiz-icon-btn flex h-10 w-10 items-center justify-center rounded-xl border p-2 shadow-md transition-all duration-300 active:scale-95 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110 ${HOME_ACTION_XS}`

  const triggerHaptic = (duration = 10) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(duration)
    }
  }

  const renderSocialIcon = (item: V3SocialItem, size: number = HOME_ICON_SIZE) => {
    if (item.isSvg) {
      const Icon = item.icon as (props: { size?: number }) => React.ReactElement
      return <Icon size={size} />
    }
    const Icon = item.icon as LucideIcon
    return <Icon size={size} strokeWidth={2.5} />
  }

  const socialInlineStyle = (label: string) => displaySocialChromeStyle(field(label), mode, socialDefaults, chromeOpts)

  return (
    <div
      className={`vbiz-home-canvas border-gold/20 relative mx-auto flex w-full max-w-120 flex-col overflow-hidden rounded-none border-x-0 font-sans transition-colors duration-500 ${
        compact ? 'min-h-full flex-1 shadow-none' : 'min-h-[calc(100dvh-72px)] shadow-2xl md:max-w-none md:border-0'
      } ${theme === 'dark' ? 'bg-[#031327] text-white' : 'bg-white text-zinc-900'}`}
    >
      <div
        className={`vbiz-home-banner pointer-events-none absolute inset-0 z-0 overflow-hidden ${theme === 'dark' ? 'bg-[#030914]' : 'bg-white'}`}
      >
        <div className="absolute inset-0 mx-auto h-full w-full overflow-hidden md:max-w-258">
          <ProfileWallpaperContent
            wallpaper={wallpaper}
            mediaUrl={coverMediaUrl}
            mediaFrame={coverMediaFrame}
            accentColor={design?.accentColor}
            mediaClassName={
              // Videos stay mix-blend-normal — lighten/screen wash them out on dark home canvases.
              // When mediaFrame is set, object-fit / position come from cover layout — skip object-cover.
              coverIsVideo
                ? compact
                  ? coverMediaFrame
                    ? 'opacity-95'
                    : 'h-full w-full object-cover opacity-95'
                  : coverMediaFrame
                    ? 'opacity-95'
                    : 'h-full w-full object-cover opacity-95 md:aspect-auto'
                : compact
                  ? coverMediaFrame
                    ? 'opacity-90 mix-blend-normal dark:opacity-[0.78] dark:mix-blend-lighten'
                    : 'h-full w-full opacity-90 mix-blend-normal dark:opacity-[0.78] dark:mix-blend-lighten'
                  : coverMediaFrame
                    ? 'opacity-90 mix-blend-normal dark:opacity-[0.78] dark:mix-blend-lighten'
                    : 'aspect-video opacity-90 mix-blend-normal md:aspect-auto dark:opacity-[0.78] dark:mix-blend-lighten'
            }
          />
        </div>
      </div>

      <div className="relative z-10 flex min-h-full w-full flex-1 flex-col justify-start">
        <div
          className={`pointer-events-none absolute top-5 left-0 z-40 flex w-full justify-center ${
            compact ? 'px-0' : 'px-2 md:top-28 md:px-0'
          }`}
        >
          <div className="relative h-0 w-full max-w-258">
            <div
              className={`vbiz-home-utility-rail pointer-events-auto absolute flex flex-col gap-1 sm:gap-2 ${compact ? 'top-20 right-1' : 'top-4 right-1 md:right-6'}`}
            >
              {/* Fixed rail: Eye → World (website) → Language → CRM → Theme */}
              <IconHoverTooltip label="Total views" placement="left">
                <button
                  type="button"
                  aria-label="Total views"
                  className="group relative cursor-pointer transition-transform active:scale-95 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105"
                  onClick={() => {
                    triggerHaptic(10)
                    openVbizmeLogin()
                  }}
                >
                  <span className="absolute -top-2 -right-2 z-10 rounded-full border border-red-800 bg-[#e3342f] px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                    {viewCountLabel}
                  </span>
                  <span className={railButtonClass} style={viewsChrome}>
                    <Eye size={HOME_ICON_SIZE} strokeWidth={2.5} />
                  </span>
                </button>
              </IconHoverTooltip>
              {websiteHref ? (
                <IconHoverTooltip label="Website" placement="left">
                  <a
                    href={websiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Website"
                    onClick={() => triggerHaptic(10)}
                    className={railButtonClass}
                    style={websiteChrome}
                  >
                    <Globe size={HOME_ICON_SIZE} strokeWidth={2.5} />
                  </a>
                </IconHoverTooltip>
              ) : (
                <IconHoverTooltip label="Website" placement="left">
                  <button
                    type="button"
                    aria-label="Website"
                    className={railButtonClass}
                    style={websiteChrome}
                    onClick={() => triggerHaptic(10)}
                  >
                    <Globe size={HOME_ICON_SIZE} strokeWidth={2.5} />
                  </button>
                </IconHoverTooltip>
              )}
              <IconHoverTooltip label="Language" placement="left">
                <button
                  type="button"
                  aria-label="Language"
                  className={`${railButtonClass} notranslate h-auto min-h-10 w-auto min-w-10 flex-col gap-0.5 px-1 py-1`}
                  style={languageChrome}
                  onClick={() => {
                    triggerHaptic(10)
                    onAction?.('language')
                  }}
                >
                  <SelectedLanguageMark
                    showName={false}
                    flagWidth={40}
                    flagClassName="h-5 w-7 rounded-[3px] object-cover shadow-sm ring-1 ring-black/15"
                  />
                </button>
              </IconHoverTooltip>
              {showCrm && (
                <button
                  type="button"
                  title="CRM"
                  aria-label="Open CRM"
                  className={`${railButtonClass} text-[10px] font-black tracking-wide`}
                  style={crmChrome}
                  onClick={() => {
                    triggerHaptic(10)
                    openVbizmeCrm()
                  }}
                >
                  CRM
                </button>
              )}
              {showThemeToggle ? (
                <IconHoverTooltip label="Toggle Theme" placement="left">
                  <button
                    type="button"
                    aria-label="Toggle Theme"
                    onClick={() => {
                      triggerHaptic(10)
                      toggleTheme?.()
                    }}
                    className={railButtonClass}
                    style={themeToggleChrome}
                  >
                    {theme === 'dark' ? (
                      <Sun size={HOME_ICON_SIZE} strokeWidth={2.5} />
                    ) : (
                      <Moon size={HOME_ICON_SIZE} strokeWidth={2.5} />
                    )}
                  </button>
                </IconHoverTooltip>
              ) : null}
            </div>
          </div>
        </div>

        {/* Phone View — also used by the editor preview frame */}
        <div
          className={`vbiz-home-phone-stack relative flex flex-col items-center ${
            compact ? 'flex-1 pt-16 pb-5' : 'flex-1 pt-6.25 pb-2 sm:pb-17.5 md:hidden'
          }`}
        >
          {showSocialRail && (
            <div
              className={`vbiz-home-social-rail absolute z-30 flex flex-col gap-2 ${compact ? 'top-24 left-0' : 'top-8 left-2'}`}
            >
              {visibleSocials.map((item) => {
                const href = resolveSocialLinkHref(item.label, socialHref, personal.whatsapp)
                return (
                  <IconHoverTooltip key={item.label} label={item.title} placement="right">
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.title}
                      onClick={() => {
                        triggerHaptic(10)
                        onTrackedSocialClick(item.label, cardOwnerId, cardSlug)
                      }}
                      className={socialMobileBtnClass}
                      style={socialInlineStyle(item.label)}
                    >
                      {renderSocialIcon(item, HOME_ICON_SIZE)}
                    </a>
                  </IconHoverTooltip>
                )
              })}
              <GameIdsRail games={social.games} buttonClassName={socialMobileBtnClass} tooltipPlacement="right" />
            </div>
          )}

          <div
            className={`vbiz-home-avatar relative z-20 mx-auto mb-2 max-w-60 overflow-hidden border-2 border-white bg-black shadow-[0_10px_30px_rgba(0,0,0,0.5)] ${
              avatarHeightAdjusted ? '' : 'aspect-4/4.5'
            } ${compact ? 'w-[52%]' : 'w-[56%] sm:w-[60%] md:w-[65%]'}`}
            style={avatarHeightAdjusted ? { aspectRatio: profileFramePhoneAspect(avatarFrame) } : undefined}
          >
            <ProfileMedia
              src={profileSrc}
              alt={personal.fullName ? `${personal.fullName} profile` : 'Profile'}
              className="h-full w-full object-cover object-top"
              mediaFrame={field('Profile Image/Video').mediaFrame}
            />
          </div>

          <div className="vbiz-home-mid-stack relative z-20 mt-5 flex w-full flex-1 flex-col items-center">
            <div className="vbiz-home-mid-actions flex flex-wrap items-center justify-center gap-2">
              {showShare && (
                <IconHoverTooltip label="Share">
                  <button
                    aria-label="Share"
                    type="button"
                    className={midActionBtnClass}
                    style={shareChrome}
                    onClick={() => {
                      triggerHaptic(10)
                      onAction?.('share')
                    }}
                  >
                    <Share2 size={HOME_ICON_SIZE} strokeWidth={2.5} />
                  </button>
                </IconHoverTooltip>
              )}
              {showNotifications ? (
                <IconHoverTooltip label="Notifications">
                  <button
                    aria-label="Notifications"
                    type="button"
                    className={`${midActionBtnClass} group relative`}
                    style={notificationsChrome}
                    onClick={() => {
                      triggerHaptic(10)
                      onAction?.('settings')
                    }}
                  >
                    <Bell size={HOME_ICON_SIZE} strokeWidth={2.5} />
                    <div className="absolute top-2 right-2 h-2 w-2 rounded-full border border-black bg-red-500" />
                  </button>
                </IconHoverTooltip>
              ) : null}
              {showNotepad ? (
                <IconHoverTooltip label="Notes">
                  <button
                    aria-label="Notes"
                    className={midActionBtnClass}
                    style={notepadChrome}
                    onClick={() => {
                      triggerHaptic(10)
                      onAction?.('notepad')
                    }}
                  >
                    <FileText size={HOME_ICON_SIZE} strokeWidth={2.5} />
                  </button>
                </IconHoverTooltip>
              ) : null}
              {showOneOnOne ? (
                <IconHoverTooltip label="1-on-1">
                  <button
                    type="button"
                    aria-label="Request 1-on-1"
                    className={`vbiz-icon-btn group flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2.5 transition-all duration-300 active:scale-95 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110 ${HOME_ACTION_XS_LABELED}`}
                    style={oneOnOneChrome}
                    onClick={() => {
                      triggerHaptic(10)
                      onAction?.('one_on_one')
                    }}
                  >
                    <CalendarDays size={HOME_ICON_SIZE} strokeWidth={2.5} className={HOME_ACTION_XS_ICON} />
                    <span className={`text-[10px] font-black tracking-wide whitespace-nowrap ${HOME_ACTION_XS_LABEL}`}>
                      1-ON-1
                    </span>
                  </button>
                </IconHoverTooltip>
              ) : null}
            </div>

            {showName && (
              <h1
                className={`vbiz-home-heading notranslate mt-4 mb-0.5 px-4 text-center text-[22px] leading-tight font-bold tracking-tight ${identityColors.nameClassName}`}
                style={identityColors.nameStyle}
              >
                {personal.fullName}
              </h1>
            )}
            {designationLine && (
              <p
                className={`vbiz-home-description notranslate mb-2 text-center text-[16px] font-medium opacity-90 sm:text-left ${identityColors.professionClassName}`}
                style={identityColors.professionStyle}
              >
                {designationLine}
              </p>
            )}
            {licenseLine ? (
              <p
                className={`vbiz-home-description notranslate mb-2 text-center text-sm font-semibold tracking-wide ${identityColors.professionClassName}`}
                style={identityColors.professionStyle}
              >
                {licenseLine}
              </p>
            ) : null}

            <ProfileActionButtons theme={theme} onAction={onAction} visibleOn="mobile" />
          </div>
        </div>

        {/* Desktop View — skipped in the preview frame, which is phone width */}
        {compact ? null : (
          <div className="relative z-20 mx-auto hidden h-full w-full max-w-258 flex-col justify-between gap-8 px-6 pb-24 md:flex">
            <div className="mt-16 flex items-start gap-12 xl:gap-20">
              <div
                className={`group relative mt-4 shrink-0 overflow-hidden rounded-2xl border-4 border-white/20 bg-black shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-md ${
                  avatarHeightAdjusted ? 'w-70 xl:w-75' : 'h-80 w-70 xl:h-87.5 xl:w-75'
                }`}
                style={avatarHeightAdjusted ? { height: profileFrameDesktopHeight(avatarFrame) } : undefined}
              >
                <ProfileMedia
                  src={profileSrc}
                  alt={personal.fullName ? `${personal.fullName} profile` : 'Profile'}
                  className="h-full w-full object-cover object-top opacity-90 transition-opacity hover:opacity-100"
                  mediaFrame={field('Profile Image/Video').mediaFrame}
                />
                {profileIsVideo && (
                  <div className="border-gold/40 absolute top-3 right-3 z-30 flex items-center gap-1.5 rounded-full border bg-black/60 px-3 py-1.5 shadow-lg backdrop-blur-md transition-colors group-hover:bg-black/80">
                    <CreditCard size={14} className="text-gold" />
                    <span className="text-gold text-[10px] font-black tracking-widest">
                      {t('hero.premium', 'PREMIUM')}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col pt-8 drop-shadow-2xl xl:pt-12">
                {showName && (
                  <h1
                    className={`vbiz-home-heading notranslate mt-6 mb-2 text-[44px] leading-[1.1] font-black tracking-tight xl:text-[46px] ${identityColors.nameClassName}`}
                    style={identityColors.nameStyle}
                  >
                    {personal.fullName}
                  </h1>
                )}
                {designationLine && (
                  <p
                    className={`vbiz-home-description notranslate mb-5 ml-1 w-fit text-center text-[20px] font-bold sm:text-left xl:text-[24px] ${identityColors.professionClassName}`}
                    style={identityColors.professionStyle}
                  >
                    {designationLine}
                  </p>
                )}
                {licenseLine ? (
                  <p
                    className={`vbiz-home-description notranslate mb-5 ml-1 w-fit text-base font-semibold tracking-wide ${identityColors.professionClassName}`}
                    style={identityColors.professionStyle}
                  >
                    {licenseLine}
                  </p>
                ) : null}

                <div className="mb-4 flex flex-wrap items-center gap-2">
                  {showShare && (
                    <IconHoverTooltip label="Share">
                      <button
                        type="button"
                        aria-label="Share"
                        className={`vbiz-icon-btn flex h-10 w-10 items-center justify-center rounded-full border-2 p-2 shadow-lg transition-all duration-300 active:scale-95 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110 ${HOME_ACTION_XS}`}
                        style={shareChrome}
                        onClick={() => {
                          triggerHaptic(10)
                          onAction?.('share')
                        }}
                      >
                        <Share2 size={HOME_ICON_SIZE} strokeWidth={2.5} />
                      </button>
                    </IconHoverTooltip>
                  )}
                  {showNotifications ? (
                    <IconHoverTooltip label="Notifications">
                      <button
                        type="button"
                        aria-label="Notifications"
                        className={`vbiz-icon-btn group relative flex h-10 w-10 items-center justify-center rounded-full border-2 p-2 shadow-lg transition-all duration-300 active:scale-95 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110 ${HOME_ACTION_XS}`}
                        style={notificationsChrome}
                        onClick={() => {
                          triggerHaptic(10)
                          onAction?.('settings')
                        }}
                      >
                        <Bell size={HOME_ICON_SIZE} strokeWidth={2.5} />
                        <div className="absolute top-2 right-2 h-2 w-2 rounded-full border border-black bg-red-500" />
                      </button>
                    </IconHoverTooltip>
                  ) : null}
                  {showNotepad ? (
                    <IconHoverTooltip label="Notes">
                      <button
                        type="button"
                        aria-label="Notes"
                        className={`vbiz-icon-btn flex h-10 w-10 items-center justify-center rounded-full border-2 p-2 shadow-lg transition-all duration-300 active:scale-95 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110 ${HOME_ACTION_XS}`}
                        style={notepadChrome}
                        onClick={() => {
                          triggerHaptic(10)
                          onAction?.('notepad')
                        }}
                      >
                        <FileText size={HOME_ICON_SIZE} strokeWidth={2.5} />
                      </button>
                    </IconHoverTooltip>
                  ) : null}
                  {showOneOnOne ? (
                    <IconHoverTooltip label="1-on-1">
                      <button
                        type="button"
                        aria-label="Request 1-on-1"
                        className={`vbiz-icon-btn flex h-10 items-center justify-center gap-1.5 rounded-full border-2 px-3 shadow-lg transition-all duration-300 active:scale-95 [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110 ${HOME_ACTION_XS_LABELED}`}
                        style={oneOnOneChrome}
                        onClick={() => {
                          triggerHaptic(10)
                          onAction?.('one_on_one')
                        }}
                      >
                        <CalendarDays size={HOME_ICON_SIZE} strokeWidth={2.5} className={HOME_ACTION_XS_ICON} />
                        <span
                          className={`text-[11px] font-black tracking-wide whitespace-nowrap ${HOME_ACTION_XS_LABEL}`}
                        >
                          1-ON-1
                        </span>
                      </button>
                    </IconHoverTooltip>
                  ) : null}
                </div>

                {showSocialRail && (
                  <div className="ml-1 flex max-w-full flex-col items-start gap-2">
                    {visibleSocials.length > 0 && (
                      <div className="flex max-w-full flex-wrap gap-2 sm:gap-3">
                        {visibleSocials.map((item) => {
                          const href = resolveSocialLinkHref(item.label, socialHref, personal.whatsapp)
                          return (
                            <IconHoverTooltip key={item.label} label={item.title}>
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={item.title}
                                onClick={() => onTrackedSocialClick(item.label, cardOwnerId, cardSlug)}
                                className={socialDesktopBtnClass}
                                style={socialInlineStyle(item.label)}
                              >
                                {renderSocialIcon(item, HOME_ICON_SIZE)}
                              </a>
                            </IconHoverTooltip>
                          )
                        })}
                      </div>
                    )}
                    <GameIdsRail
                      games={social.games}
                      buttonClassName={socialDesktopBtnClass}
                      tooltipPlacement="top"
                      wrapperClassName="flex max-w-full flex-wrap gap-2 sm:gap-3"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="mt-auto mb-16 flex w-full items-end justify-between xl:mb-20">
              <div className="flex w-full items-end justify-between gap-12 xl:gap-24">
                <ProfileActionButtons
                  theme={theme}
                  onAction={onAction}
                  visibleOn="desktop"
                  className="flex w-full max-w-105 flex-col gap-3 xl:max-w-120"
                />

                {contactItems.length > 0 && (
                  <div className="mt-auto grid max-w-120 flex-1 shrink-0 grid-cols-2 gap-x-3 gap-y-2">
                    {contactItems.map((item) => (
                      <div
                        key={item.label}
                        className={`vbiz-hero-card group flex flex-col justify-center rounded-2xl p-3 shadow-md transition-all ${theme === 'dark' ? 'border-gold/20 bg-ocean-dark/60 hover:border-gold hover:bg-ocean-light/50 border' : 'border-gold/55 hover:border-gold hover:bg-gold/5 border bg-white'} ${item.colSpan === 2 ? 'col-span-2' : 'col-span-1'}`}
                        style={
                          item.style?.backgroundColor ? { backgroundColor: item.style.backgroundColor } : undefined
                        }
                      >
                        <div className="mb-0.5 flex items-center gap-2">
                          <item.icon
                            className={`transition-colors ${theme === 'dark' ? 'text-gold/70 group-hover:text-gold' : 'text-amber-800 group-hover:text-amber-900'}`}
                            size={12}
                            strokeWidth={2.5}
                            style={item.style?.iconColor ? { color: item.style.iconColor } : undefined}
                          />
                          <span
                            className={`text-[10px] font-bold tracking-widest uppercase ${theme === 'dark' ? 'text-white/40' : 'text-zinc-400'}`}
                          >
                            {item.label}
                          </span>
                        </div>
                        {item.isLink && item.href ? (
                          <a
                            href={item.href}
                            {...(item.href.startsWith('https://')
                              ? { target: '_blank' as const, rel: 'noopener noreferrer' }
                              : {})}
                            className={`truncate text-[13px] font-semibold hover:underline ${theme === 'dark' ? 'text-white' : 'text-zinc-800'}`}
                            style={item.style?.textColor ? { color: item.style.textColor } : undefined}
                          >
                            {item.value}
                          </a>
                        ) : (
                          <span
                            className={`truncate text-[13px] font-semibold ${theme === 'dark' ? 'text-white' : 'text-zinc-800'}`}
                            style={item.style?.textColor ? { color: item.style.textColor } : undefined}
                          >
                            {item.value}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
