import { normalizeNavOrderWithPinnedEnds, normalizeNavOrderWithRequiredTabs } from '@/lib/createCardTabs'
import { isImageUrl } from '@/lib/mediaUrl'
import type { ThemeMode } from '@/lib/theme/cardThemeContract'
import { readableForeground } from '@/lib/theme/resolveCardTheme'
import { canonicalCssColor } from '@/lib/theme/sectionStyleDefaults'
import {
  LOCKED_NAV_ITEM_IDS,
  NAV_BAR_FIELDS,
  NAV_BAR_NAV_ITEMS,
  NAV_LABELS_HIDDEN_BY_DEFAULT,
  TAB_ID_TO_NAV_LABEL,
} from '@/lib/vcardNavbar'
import type { VCardData, VCardPersonal } from '@/types/vcard'
import {
  clearFieldDisplayColors,
  createDefaultDisplaySettings,
  createDefaultFieldConfig,
  fieldHasColorOverrides,
  fieldModeHasColors,
  normalizeFieldConfig,
  type DisplayFieldConfig,
  type DisplayFieldModeColors,
  type VCardDisplaySettings,
} from '@/types/vcardDisplaySettings'
import type { CSSProperties } from 'react'

type CSSPropertiesWithVariables = CSSProperties & {
  [name: `--${string}`]: string | number | undefined
}

export { NAV_BAR_FIELDS } from '@/lib/vcardNavbar'

export {
  clearFieldDisplayColors,
  createDefaultDisplaySettings,
  createDefaultFieldConfig,
  fieldHasColorOverrides,
  fieldModeHasColors,
  normalizeFieldConfig,
} from '@/types/vcardDisplaySettings'

export type { DisplayFieldModeColors }

type ThemeBrandColors = {
  primaryColor?: string
  secondaryColor?: string
  accentColor?: string
}

export type FieldThemeColorDefaults = {
  light: { text: string; bg: string; icon: string }
  dark: { text: string; bg: string; icon: string }
}

export type ThemeModeColorSets = {
  light: { primary: string; secondary: string; accent: string }
  dark: { primary: string; secondary: string; accent: string }
}

function fallbackPrimary(profileTemplate: 'v1' | 'v2' | 'v3') {
  return profileTemplate === 'v1' ? '#dcc969' : profileTemplate === 'v3' ? '#eed677' : '#eab308'
}

function fallbackSecondary(profileTemplate: 'v1' | 'v2' | 'v3') {
  return profileTemplate === 'v1' ? '#0a0a0a' : profileTemplate === 'v3' ? '#0f2c4d' : '#18181b'
}

/**
 * Defaults for primary-fill controls (social networks, My vCard, Get your VCard Now).
 * Prefer per-mode theme_config colors so Card Settings pickers match the public card.
 */
export function getFieldThemeColorDefaults(
  theme?: ThemeBrandColors,
  profileTemplate: 'v1' | 'v2' | 'v3' = 'v2',
  modeSets?: Partial<ThemeModeColorSets>
): FieldThemeColorDefaults {
  const flatPrimary = theme?.primaryColor?.trim() || fallbackPrimary(profileTemplate)
  const flatSecondary = theme?.secondaryColor?.trim() || fallbackSecondary(profileTemplate)
  const lightPrimary = modeSets?.light?.primary?.trim() || flatPrimary
  const darkPrimary = modeSets?.dark?.primary?.trim() || flatPrimary
  const lightSecondary = modeSets?.light?.secondary?.trim() || flatSecondary
  const darkSecondary = modeSets?.dark?.secondary?.trim() || flatSecondary
  const lightFg = contrastSafeForeground(lightPrimary, lightSecondary, readableForeground(lightPrimary))
  const darkFg = contrastSafeForeground(darkPrimary, darkSecondary, readableForeground(darkPrimary))
  return {
    light: { bg: lightPrimary, text: lightFg, icon: lightFg },
    dark: { bg: darkPrimary, text: darkFg, icon: darkFg },
  }
}

/**
 * Defaults for secondary-fill controls (Share, Notes, Save Contact, Theme Toggle, rails…).
 * Card Settings pickers and public chrome both use Template secondary as the solid BG.
 */
export function getFieldSecondaryThemeColorDefaults(
  theme?: ThemeBrandColors,
  profileTemplate: 'v1' | 'v2' | 'v3' = 'v2',
  modeSets?: Partial<ThemeModeColorSets>
): FieldThemeColorDefaults {
  const flatPrimary = theme?.primaryColor?.trim() || fallbackPrimary(profileTemplate)
  const flatSecondary = theme?.secondaryColor?.trim() || fallbackSecondary(profileTemplate)
  const lightPrimary = modeSets?.light?.primary?.trim() || flatPrimary
  const darkPrimary = modeSets?.dark?.primary?.trim() || flatPrimary
  const lightSecondary = modeSets?.light?.secondary?.trim() || flatSecondary
  const darkSecondary = modeSets?.dark?.secondary?.trim() || flatSecondary
  const lightFg = contrastSafeForeground(lightSecondary, lightPrimary, readableForeground(lightSecondary))
  const darkFg = contrastSafeForeground(darkSecondary, darkPrimary, readableForeground(darkSecondary))
  return {
    light: { bg: lightSecondary, text: lightFg, icon: lightFg },
    dark: { bg: darkSecondary, text: darkFg, icon: darkFg },
  }
}

/** Build picker defaults from the same theme_config the public card CSS uses. */
export function fieldThemeDefaultsFromThemeConfig(
  themeConfig: {
    colors: {
      light: { primary: string; secondary: string; accent: string }
      dark: { primary: string; secondary: string; accent: string }
    }
  },
  theme?: ThemeBrandColors,
  profileTemplate: 'v1' | 'v2' | 'v3' = 'v2'
): { primary: FieldThemeColorDefaults; secondary: FieldThemeColorDefaults } {
  const modeSets: ThemeModeColorSets = {
    light: {
      primary: themeConfig.colors.light.primary,
      secondary: themeConfig.colors.light.secondary,
      accent: themeConfig.colors.light.accent,
    },
    dark: {
      primary: themeConfig.colors.dark.primary,
      secondary: themeConfig.colors.dark.secondary,
      accent: themeConfig.colors.dark.accent,
    },
  }
  return {
    primary: getFieldThemeColorDefaults(theme, profileTemplate, modeSets),
    secondary: getFieldSecondaryThemeColorDefaults(theme, profileTemplate, modeSets),
  }
}

/**
 * Home Page Settings text colors — same tokens the public card paints:
 * `--vbiz-home-heading` = light secondary / dark white
 * `--vbiz-home-description` = mode primary
 * `vCard Header Color` falls back to the heading token on the public card.
 */
export function homePageIdentityDefaultsFromThemeConfig(themeConfig: {
  colors: {
    light: { primary: string; secondary: string; accent: string }
    dark: { primary: string; secondary: string; accent: string }
  }
}): {
  heading: FieldThemeColorDefaults
  description: FieldThemeColorDefaults
  header: FieldThemeColorDefaults
} {
  const lightPrimary = themeConfig.colors.light.primary.trim()
  const darkPrimary = themeConfig.colors.dark.primary.trim()
  const lightSecondary = themeConfig.colors.light.secondary.trim()
  const darkHeading = '#ffffff'

  const heading: FieldThemeColorDefaults = {
    light: { bg: lightSecondary, text: lightSecondary, icon: lightSecondary },
    dark: { bg: darkHeading, text: darkHeading, icon: darkHeading },
  }
  const description: FieldThemeColorDefaults = {
    light: { bg: lightPrimary, text: lightPrimary, icon: lightPrimary },
    dark: { bg: darkPrimary, text: darkPrimary, icon: darkPrimary },
  }
  return { heading, description, header: heading }
}

/** Prefer brand secondary when it stays readable on the fill; otherwise WCAG pair. */
function contrastSafeForeground(fill: string, preferred: string, fallback: string): string {
  if (!preferred?.trim() || preferred.trim().toLowerCase() === fill.trim().toLowerCase()) return fallback
  const preferredLum = luminanceOrNull(preferred)
  const fillLum = luminanceOrNull(fill)
  if (preferredLum == null || fillLum == null) return fallback
  if (fillLum > 0.55 && preferredLum > 0.75) return fallback
  if (fillLum <= 0.55 && preferredLum < 0.2) return fallback
  return preferred.trim()
}

function luminanceOrNull(hex: string): number | null {
  const raw = hex.trim()
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) return null
  let h = raw.slice(1)
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('')
  }
  const r = parseInt(h.slice(0, 2), 16) / 255
  const g = parseInt(h.slice(2, 4), 16) / 255
  const b = parseInt(h.slice(4, 6), 16) / 255
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function firstColor(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim()
    if (trimmed) return trimmed
  }
  return undefined
}

/**
 * Resolve owner colors for the active theme mode.
 * Legacy flat colors apply to light only so dark mode keeps Template theme tokens.
 */
export function resolveFieldModeColors(
  config: DisplayFieldConfig | undefined,
  mode: ThemeMode,
  options?: { preferText?: boolean }
): { fill?: string; fg?: string } {
  if (!config) return {}
  const nested = mode === 'dark' ? config.dark : config.light
  const preferText = options?.preferText === true
  if (fieldModeHasColors(nested)) {
    return {
      fill: firstColor(nested?.backgroundColor),
      fg: preferText
        ? firstColor(nested?.textColor, nested?.iconColor)
        : firstColor(nested?.iconColor, nested?.textColor),
    }
  }
  if (mode === 'light') {
    return {
      fill: firstColor(config.backgroundColor),
      fg: preferText ? firstColor(config.textColor, config.iconColor) : firstColor(config.iconColor, config.textColor),
    }
  }
  return {}
}

/** Values shown in light/dark pickers (saved override or Template brand default). */
export function getFieldModePickerValues(
  config: DisplayFieldConfig,
  mode: ThemeMode,
  defaults: { text: string; bg: string; icon: string }
): { text: string; bg: string; icon: string } {
  const nested = mode === 'dark' ? config.dark : config.light
  if (fieldModeHasColors(nested)) {
    return {
      text: firstColor(nested?.textColor, nested?.iconColor) || defaults.text,
      bg: firstColor(nested?.backgroundColor) || defaults.bg,
      icon: firstColor(nested?.iconColor, nested?.textColor) || defaults.icon,
    }
  }
  if (mode === 'light') {
    return {
      text: firstColor(config.textColor, config.iconColor) || defaults.text,
      bg: firstColor(config.backgroundColor) || defaults.bg,
      icon: firstColor(config.iconColor, config.textColor) || defaults.icon,
    }
  }
  return defaults
}

function storedCssColor(value: string | undefined): string | undefined {
  if (!value?.trim()) return undefined
  return canonicalCssColor(value, true) || undefined
}

/** Patch light or dark colors. A chosen text or icon color is kept. Readable text is filled only when none is set. */
export function buildModeColorPatch(
  config: DisplayFieldConfig,
  mode: ThemeMode,
  patch: Partial<DisplayFieldModeColors>
): Partial<DisplayFieldConfig> {
  const current = { ...(mode === 'dark' ? config.dark : config.light) }
  const next: DisplayFieldModeColors = { ...current }
  if ('backgroundColor' in patch)
    next.backgroundColor = storedCssColor(patch.backgroundColor) ?? current.backgroundColor
  if ('textColor' in patch) next.textColor = storedCssColor(patch.textColor) ?? current.textColor
  if ('iconColor' in patch) next.iconColor = storedCssColor(patch.iconColor) ?? current.iconColor

  if (patch.backgroundColor?.trim() && !next.textColor?.trim() && !next.iconColor?.trim()) {
    const fill = storedCssColor(patch.backgroundColor)
    if (fill) next.textColor = readableForeground(fill)
  }

  const cleanedMode = normalizeFieldConfig({
    visible: config.visible,
    [mode]: next,
  })[mode]

  return {
    light: mode === 'light' ? cleanedMode : config.light,
    dark: mode === 'dark' ? cleanedMode : config.dark,
    textColor: undefined,
    backgroundColor: undefined,
    iconColor: undefined,
  }
}

export function setCategoryResetColors(settings: VCardDisplaySettings, keys: readonly string[]): VCardDisplaySettings {
  let next = settings
  for (const key of keys) {
    const current = getFieldConfig(next, key)
    if (!fieldHasColorOverrides(current)) continue
    next = {
      ...next,
      fields: {
        ...next.fields,
        [key]: clearFieldDisplayColors(current),
      },
    }
  }
  return next
}

export const MY_INFO_FIELDS = [
  'MyInfo section Name',
  'MyInfo Profession',
  'MyInfo Designation',
  'MyInfo Company',
  'MyInfo Address',
  'MyInfo Email',
  'MyInfo Phone',
  'MyInfo Whatsapp',
  'MyInfo Company / Office Name',
  'MyInfo section Company / Office Name',
  'MyInfo Relationship Status',
  'MyInfo Website',
  'Name',
  'Profession',
  'Designation',
  'Age',
  'Gender',
  'About Me',
] as const

/** Social network icons — Template primary BG on the public card. */
export const SOCIAL_NETWORK_FIELDS = [
  'FaceBook',
  'Twitter',
  'Instagram',
  'TikTok',
  'Youtube',
  'LinkedIn',
  'Whatsapp',
  'Rumble',
  'Truth',
  'Pinterest',
] as const

export const SOCIAL_LINK_FIELDS = [
  ...SOCIAL_NETWORK_FIELDS,
  'Share',
  'Notifications',
  'Notepad',
  '1-on-1',
  'Vcard View Counter',
  'Language',
  'CRM',
  'Website',
] as const

/** Primary-fill CTAs in General Settings (same primary BG as social network icons). */
export const PRIMARY_BG_GENERAL_FIELDS = ['My vCard Btn', 'Get your VCard Now'] as const

export const PRIMARY_BG_DISPLAY_FIELD_SET = new Set<string>([...SOCIAL_NETWORK_FIELDS, ...PRIMARY_BG_GENERAL_FIELDS])

export function isPrimaryBgDisplayField(key: string): boolean {
  return PRIMARY_BG_DISPLAY_FIELD_SET.has(key)
}

export const ICON_FIELDS = [
  'Profession Icon',
  'Name',
  'Age Icon',
  'Address Icon',
  'Email Icon',
  'Phone Icon',
  'Company/Office Icon',
  'Gender Icon',
  'Relationship Status Icon',
  'My Info Website Icon',
  'My Info Whatsapp',
] as const

/** Public My Info tab Call / Text / Email pills (Card Settings → My Info Buttons). */
export const MY_INFO_ACTION_FIELDS = ['My Info Call Btn', 'My Info Text Btn', 'My Info Email Btn'] as const

export const GENERAL_SETTINGS_FIELDS = [
  'Pages Header',
  'Save Contact',
  'Save to Wallet',
  'My Info Btn',
  'My vCard Btn',
  'Theme Toggle',
  'Get your VCard Now',
] as const

/**
 * Defaults for My Info Call / Text / Email.
 * Same Template secondary (or Button-type remapped fill) as other action chrome —
 * never the static template gold fallback when theme_config is present.
 */
export function getMyInfoActionButtonColorDefaults(
  theme?: ThemeBrandColors,
  profileTemplate: 'v1' | 'v2' | 'v3' = 'v2',
  modes?: Partial<ThemeModeColorSets> & {
    /** @deprecated use modes.light.primary / modes.dark.primary */
    lightPrimary?: string
    darkPrimary?: string
    lightSecondary?: string
    darkSecondary?: string
  }
): FieldThemeColorDefaults {
  const modeSets: Partial<ThemeModeColorSets> = {
    light: {
      primary: modes?.light?.primary || modes?.lightPrimary || '',
      secondary: modes?.light?.secondary || modes?.lightSecondary || '',
      accent: modes?.light?.accent || '',
    },
    dark: {
      primary: modes?.dark?.primary || modes?.darkPrimary || '',
      secondary: modes?.dark?.secondary || modes?.darkSecondary || '',
      accent: modes?.dark?.accent || '',
    },
  }
  return getFieldSecondaryThemeColorDefaults(theme, profileTemplate, modeSets)
}

/** Legacy key kept for API/visibility sync; colors live on Social → Share. */
export const LEGACY_SHARE_BTN_FIELD = 'Share Btn' as const

/** Utility / action fields that default to Template secondary as background. */
export const SECONDARY_BG_DISPLAY_FIELDS = [
  'Share',
  LEGACY_SHARE_BTN_FIELD,
  'Notifications',
  'Notepad',
  '1-on-1',
  'Vcard View Counter',
  'Language',
  'CRM',
  'Website',
  'Save Contact',
  'Save to Wallet',
  'My Info Btn',
  'Theme Toggle',
  ...MY_INFO_ACTION_FIELDS,
] as const

export const SECONDARY_BG_DISPLAY_FIELD_SET = new Set<string>(SECONDARY_BG_DISPLAY_FIELDS)

export function isSecondaryBgDisplayField(key: string): boolean {
  return SECONDARY_BG_DISPLAY_FIELD_SET.has(key)
}

export const HOME_PAGE_FIELDS = [
  'Intro vCard Video',
  'Intro YouTube vCard Video Link',
  'Background Music',
  'YouTube Background Music Link',
  'Background Video/Image',
  'Profile Image/Video',
  'Home Heading Color',
  'Home Description Color',
  'vCard Header Color',
  'Repeat Background Music',
] as const

/** Home fields that store a media/URL `customValue` (not colors or toggle-only). */
export const HOME_PAGE_URL_FIELDS = new Set<string>([
  'Intro vCard Video',
  'Intro YouTube vCard Video Link',
  'Background Music',
  'YouTube Background Music Link',
  'Background Video/Image',
  'Profile Image/Video',
])

/** Home fields that expose light/dark text color pickers. */
export const HOME_PAGE_COLOR_FIELDS = new Set<string>([
  'Home Heading Color',
  'Home Description Color',
  'vCard Header Color',
])

export const ALL_DISPLAY_FIELD_KEYS = [
  ...MY_INFO_FIELDS,
  ...SOCIAL_LINK_FIELDS,
  ...ICON_FIELDS,
  ...GENERAL_SETTINGS_FIELDS,
  ...MY_INFO_ACTION_FIELDS,
  LEGACY_SHARE_BTN_FIELD,
  ...HOME_PAGE_FIELDS,
  ...NAV_BAR_FIELDS,
] as const

/** Maps back-office My Info labels to personal data keys on the vCard. */
export const MY_INFO_TO_PERSONAL: Record<string, keyof VCardPersonal> = {
  'MyInfo section Name': 'fullName',
  Name: 'fullName',
  'MyInfo Profession': 'profession',
  Profession: 'profession',
  'MyInfo Designation': 'designation',
  Designation: 'designation',
  'MyInfo Company': 'company',
  'MyInfo Company / Office Name': 'company',
  'MyInfo section Company / Office Name': 'company',
  'MyInfo Address': 'address',
  'MyInfo Email': 'email',
  'MyInfo Phone': 'phone',
  'MyInfo Whatsapp': 'whatsapp',
  'MyInfo Website': 'website',
  'MyInfo Relationship Status': 'relationship',
  Gender: 'gender',
  'About Me': 'about',
}

export { NAV_LABEL_TO_TAB_ID, TAB_ID_TO_NAV_LABEL } from '@/lib/vcardNavbar'

/** Maps social link setting labels to lucide/network keys used in the profile home grid. */
export const SOCIAL_LABEL_TO_NETWORK: Record<string, string> = {
  FaceBook: 'facebook',
  Twitter: 'twitter',
  Instagram: 'instagram',
  LinkedIn: 'linkedin',
  Youtube: 'youtube',
  Whatsapp: 'whatsapp',
  Website: 'website',
}

const DEFAULT_SETTINGS = createDefaultDisplaySettings([...ALL_DISPLAY_FIELD_KEYS], NAV_LABELS_HIDDEN_BY_DEFAULT)

function getDefaultConfigForKey(key: string): DisplayFieldConfig {
  return createDefaultFieldConfig(NAV_LABELS_HIDDEN_BY_DEFAULT.has(key) ? { visible: false } : undefined)
}

export function resolveDisplaySettings(raw?: VCardDisplaySettings | null): VCardDisplaySettings {
  if (!raw) return DEFAULT_SETTINGS
  const fields = { ...DEFAULT_SETTINGS.fields }
  for (const [key, config] of Object.entries(raw.fields || {})) {
    // Keep Card Settings colors for public vCard; only strip legacy auto #000/#fff placeholders.
    fields[key] = normalizeFieldConfig({ ...fields[key], ...config })
  }
  const editorNavOrder = Array.isArray(raw.editorNavOrder)
    ? raw.editorNavOrder.filter((id): id is string => typeof id === 'string' && Boolean(id))
    : undefined
  return {
    globalEnabled: raw.globalEnabled ?? true,
    fields,
    ...(editorNavOrder?.length ? { editorNavOrder } : {}),
    ...(raw.navOrderCustomized ? { navOrderCustomized: true } : {}),
  }
}

/** Colors shown in the back-office pickers when a field has no custom override yet. */
export function getFieldColorPreview(
  kind: 'text' | 'bg' | 'icon',
  theme?: { primaryColor?: string; accentColor?: string },
  profileTemplate: 'v1' | 'v2' = 'v2'
): string {
  const accent = theme?.accentColor || (profileTemplate === 'v1' ? '#dcc969' : '#eab308')
  const primary = theme?.primaryColor || accent
  switch (kind) {
    case 'text':
      return profileTemplate === 'v1' ? '#e0e0e0' : '#18181b'
    case 'bg':
      return profileTemplate === 'v1' ? '#050505' : '#fafafa'
    case 'icon':
      return accent
    default:
      return primary
  }
}

export function getFieldConfig(settings: VCardDisplaySettings, key: string): DisplayFieldConfig {
  return settings.fields[key] ?? getDefaultConfigForKey(key)
}

export function isFieldVisible(settings: VCardDisplaySettings, key: string): boolean {
  if (!settings.globalEnabled) return false
  return getFieldConfig(settings, key).visible
}

export function isFieldVisibleInProfile(settings: VCardDisplaySettings, key: string): boolean {
  return isFieldVisible(settings, key)
}

export function getDisplaySettingsFromVCard(data: VCardData): VCardDisplaySettings {
  return resolveDisplaySettings(data.displaySettings)
}

export function patchDisplayField(
  settings: VCardDisplaySettings,
  key: string,
  patch: Partial<DisplayFieldConfig>
): VCardDisplaySettings {
  const current = getFieldConfig(settings, key)
  const merged: DisplayFieldConfig = {
    ...current,
    ...patch,
    visible: patch.visible ?? current.visible,
  }
  // Explicit undefined from mode patches means "clear legacy flat colors".
  if ('textColor' in patch && patch.textColor === undefined) delete merged.textColor
  if ('backgroundColor' in patch && patch.backgroundColor === undefined) delete merged.backgroundColor
  if ('iconColor' in patch && patch.iconColor === undefined) delete merged.iconColor
  if ('light' in patch && patch.light === undefined) delete merged.light
  if ('dark' in patch && patch.dark === undefined) delete merged.dark
  if ('mediaFrame' in patch && patch.mediaFrame === undefined) delete merged.mediaFrame
  if ('clipStart' in patch && !(typeof patch.clipStart === 'number' && patch.clipStart > 0)) delete merged.clipStart
  if ('clipEnd' in patch && !(typeof patch.clipEnd === 'number' && patch.clipEnd > 0)) delete merged.clipEnd

  return {
    ...settings,
    fields: {
      ...settings.fields,
      [key]: normalizeFieldConfig(merged),
    },
    ...(settings.editorNavOrder?.length ? { editorNavOrder: settings.editorNavOrder } : {}),
    ...(settings.navOrderCustomized ? { navOrderCustomized: true } : {}),
  }
}

/**
 * Enable only the given editor nav ids (by visibility) and persist their order
 * into displaySettings for DB round-trip.
 */
export function applyEnabledNavOrderToDisplaySettings(
  settings: VCardDisplaySettings,
  navIds: string[],
  options?: { preserveCustom?: boolean }
): VCardDisplaySettings {
  const preserveCustom = options?.preserveCustom ?? Boolean(settings.navOrderCustomized)
  const normalized = preserveCustom
    ? normalizeNavOrderWithRequiredTabs(navIds)
    : normalizeNavOrderWithPinnedEnds(navIds)
  const idSet = new Set(normalized)
  let next: VCardDisplaySettings = {
    ...settings,
    fields: { ...settings.fields },
    editorNavOrder: normalized,
    ...(preserveCustom ? { navOrderCustomized: true } : { navOrderCustomized: undefined }),
  }
  for (const item of NAV_BAR_NAV_ITEMS) {
    const visible = LOCKED_NAV_ITEM_IDS.has(item.id) || idSet.has(item.id)
    next = patchDisplayField(next, item.label, { visible })
  }
  next.editorNavOrder = normalized
  if (preserveCustom) next.navOrderCustomized = true
  else delete next.navOrderCustomized
  return next
}

export function setCategoryEnableAll(
  settings: VCardDisplaySettings,
  keys: readonly string[],
  enabled: boolean
): VCardDisplaySettings {
  let next = settings
  for (const key of keys) {
    next = patchDisplayField(next, key, { visible: enabled })
  }
  return next
}

export function getPersonalValueForField(personal: VCardPersonal, fieldKey: string): string {
  const path = MY_INFO_TO_PERSONAL[fieldKey]
  if (!path) return ''
  const value = personal[path]
  return typeof value === 'string' ? value.trim() : ''
}

export function getHomeMediaUrls(settings: VCardDisplaySettings) {
  const isYoutube = (url: string) => /youtu\.?be/i.test(url)

  const visibleValue = (key: string) => {
    if (!isFieldVisible(settings, key)) return ''
    return getFieldConfig(settings, key).customValue?.trim() || ''
  }

  const introFile = visibleValue('Intro vCard Video')
  const introYoutube = visibleValue('Intro YouTube vCard Video Link')

  // Intro preloader: uploaded file preferred, otherwise YouTube link (plays inline).
  // A still image saved in the intro field is not a video; never hand it to <video>.
  const introVideo = introFile && !isYoutube(introFile) && !isImageUrl(introFile) ? introFile : ''
  /** File or YouTube URL for the public intro overlay. */
  const introPlayUrl = introVideo || introYoutube || (introFile && isYoutube(introFile) ? introFile : '')

  const bgMedia = visibleValue('Background Video/Image')
  const profileMedia = visibleValue('Profile Image/Video')
  return { introVideo, introYoutube, introPlayUrl, bgMedia, profileMedia }
}

/** Background color for nav tabs from Card Settings → Nav Bar (editor + public). */
export function getNavTabBackgroundColor(settings: VCardDisplaySettings, tabId: string): string | undefined {
  const navLabel = TAB_ID_TO_NAV_LABEL[tabId]
  if (!navLabel) return undefined
  return getFieldConfig(settings, navLabel).backgroundColor || undefined
}

/**
 * When Nav Bar settings toggles a tab's visibility, keep `editorNavOrder` in sync
 * with Add Tab so public nav enable/order stay consistent.
 */
export function syncEditorNavOrderAfterNavVisibilityChange(
  settings: VCardDisplaySettings,
  navLabel: string,
  visible: boolean
): VCardDisplaySettings {
  const navItem = NAV_BAR_NAV_ITEMS.find((item) => item.label === navLabel)
  if (!navItem) return settings
  if (LOCKED_NAV_ITEM_IDS.has(navItem.id)) {
    return patchDisplayField(settings, navLabel, { visible: true })
  }

  const currentOrder =
    Array.isArray(settings.editorNavOrder) && settings.editorNavOrder.length > 0
      ? [...settings.editorNavOrder]
      : NAV_BAR_NAV_ITEMS.filter((item) => getFieldConfig(settings, item.label).visible).map((item) => item.id)

  let nextOrder: string[]
  if (visible) {
    nextOrder = currentOrder.includes(navItem.id) ? currentOrder : [...currentOrder, navItem.id]
  } else {
    nextOrder = currentOrder.filter((id) => id !== navItem.id)
  }

  return applyEnabledNavOrderToDisplaySettings(settings, nextOrder)
}

/** Page-level colors from Card Settings → Home / Nav Bar. Home BG/banner retired in favor of Wallpaper. */
export function getPageColors(settings: VCardDisplaySettings, mode: ThemeMode = 'light') {
  const headerField = getFieldConfig(settings, 'vCard Header Color')
  const resolved = resolveFieldModeColors(headerField, mode, { preferText: true })
  const headerColor = isFieldVisible(settings, 'vCard Header Color')
    ? storedCssColor(resolved.fg) ||
      storedCssColor(resolved.fill) ||
      storedCssColor(headerField.textColor) ||
      storedCssColor(headerField.backgroundColor)
    : undefined
  const navBg = getFieldConfig(settings, 'Nav Background Color').backgroundColor || undefined
  return {
    pageBg: undefined,
    pageBanner: undefined,
    headerColor,
    navBg,
  }
}

/** First non-empty color from several Card Settings fields (e.g. Share + Share Btn). */
export function mergeDisplayFieldConfigs(...configs: Array<DisplayFieldConfig | undefined>): DisplayFieldConfig {
  const lightBg = firstColor(...configs.map((config) => config?.light?.backgroundColor))
  const lightFg = firstColor(
    ...configs.map((config) => config?.light?.iconColor),
    ...configs.map((config) => config?.light?.textColor)
  )
  const darkBg = firstColor(...configs.map((config) => config?.dark?.backgroundColor))
  const darkFg = firstColor(
    ...configs.map((config) => config?.dark?.iconColor),
    ...configs.map((config) => config?.dark?.textColor)
  )

  return normalizeFieldConfig({
    visible: configs.some((config) => config?.visible !== false),
    textColor: firstColor(...configs.map((config) => config?.textColor)),
    backgroundColor: firstColor(...configs.map((config) => config?.backgroundColor)),
    iconColor: firstColor(...configs.map((config) => config?.iconColor)),
    ...(lightBg || lightFg
      ? {
          light: {
            backgroundColor: lightBg,
            textColor: lightFg,
            iconColor: lightFg,
          },
        }
      : {}),
    ...(darkBg || darkFg
      ? {
          dark: {
            backgroundColor: darkBg,
            textColor: darkFg,
            iconColor: darkFg,
          },
        }
      : {}),
  })
}

type ChromeColorDefaults = { bg: string; text: string }

function resolveChromePaint(
  config: DisplayFieldConfig | undefined,
  mode: ThemeMode,
  defaults?: ChromeColorDefaults,
  options?: { preferText?: boolean }
): { paintFill?: string; paintFg?: string } {
  const { fill, fg } = resolveFieldModeColors(config, mode, options)
  const paintFill =
    storedCssColor(fill) || (defaults?.bg ? storedCssColor(defaults.bg) || defaults.bg.trim() : undefined)
  const paintFg =
    storedCssColor(fg) || (defaults?.text ? storedCssColor(defaults.text) || defaults.text.trim() : undefined)
  return {
    paintFill: paintFill || undefined,
    paintFg: paintFg || undefined,
  }
}

export type ChromeButtonStyle = 'solid' | 'soft' | 'outline' | 'glass' | 'filled' | 'outlined' | string

/**
 * Adapt a solid brand/custom paint to Template Settings button style (Solid / Glass / Outline / Soft).
 * Keeps Glass/Outline readable when a per-control color override is present.
 */
export function styleAwareChromePaint(
  paintFill: string | undefined,
  paintFg: string | undefined,
  buttonStyle: ChromeButtonStyle | undefined,
  mode: ThemeMode,
  outlineCompanion?: string
): { fill?: string; fg?: string } {
  if (!paintFill && !paintFg) return {}
  const style = String(buttonStyle || 'solid')
    .trim()
    .toLowerCase()
  if (!paintFill) return { fill: undefined, fg: paintFg }

  if (style === 'glass') {
    return {
      fill: `color-mix(in srgb, ${paintFill} 28%, transparent)`,
      fg: paintFg || '#ffffff',
    }
  }
  if (style === 'outline' || style === 'outlined') {
    const fill =
      mode === 'light'
        ? `color-mix(in srgb, ${paintFill} 10%, transparent)`
        : `color-mix(in srgb, ${outlineCompanion || paintFill} 55%, transparent)`
    return { fill, fg: paintFg || '#ffffff' }
  }
  if (style === 'soft') {
    return {
      fill: `color-mix(in srgb, ${paintFill} 18%, transparent)`,
      fg: paintFg || paintFill,
    }
  }
  return { fill: paintFill, fg: paintFg }
}

type ChromeStyleOptions = {
  /** Template Settings → Button style. Defaults stay on theme CSS vars when omitted. */
  buttonStyle?: ChromeButtonStyle
  /** Dark outline companion (usually secondary). */
  outlineCompanion?: string
}

/**
 * Per-button colors from Card Settings. Only emits overrides when the owner saved a
 * custom color — otherwise theme CSS vars (Solid/Glass/Outline + corner + shadow) apply.
 */
export function displaySocialChromeStyle(
  config?: DisplayFieldConfig,
  mode: ThemeMode = 'light',
  defaults?: ChromeColorDefaults,
  options?: ChromeStyleOptions
): CSSProperties | undefined {
  void defaults
  void options
  // Ignore template defaults here — CardThemeStyles already paints social from appearance.buttonStyle.
  const { fill, fg } = resolveFieldModeColors(config, mode)
  const userFill = storedCssColor(fill)
  const userFg = storedCssColor(fg)
  if (!userFill && !userFg) return undefined
  // Exact hex from Card Settings for the active light/dark mode. Beats Global Color
  // --vbiz-social-* on the profile root (Template Settings still owns radius / blur).
  const style: CSSPropertiesWithVariables = { backgroundImage: 'none' }
  if (userFill) {
    style['--vbiz-social-fill'] = userFill
    style['--vbiz-social-border-color'] = userFill
    style.backgroundColor = userFill
    style.borderColor = userFill
  }
  if (userFg) {
    style['--vbiz-social-fg'] = userFg
    style.color = userFg
  }
  return style
}

export function displayIconChromeStyle(
  config?: DisplayFieldConfig,
  mode: ThemeMode = 'light',
  defaults?: ChromeColorDefaults,
  options?: ChromeStyleOptions
): CSSProperties | undefined {
  void defaults
  void options
  const { fill, fg } = resolveFieldModeColors(config, mode)
  const userFill = storedCssColor(fill)
  const userFg = storedCssColor(fg)
  if (!userFill && !userFg) return undefined
  // Card Settings override layer (--vbiz-control-*) beats Global Color secondary tokens
  // on .vbiz-icon-btn. Exact hex for the active light/dark mode — no glass/outline wash,
  // and do not inject Template defaults for the unset channel.
  const style: CSSPropertiesWithVariables = { backgroundImage: 'none' }
  if (userFill) {
    style['--vbiz-control-fill'] = userFill
    style['--vbiz-control-border-color'] = userFill
    style['--vbiz-btn-secondary-fill'] = userFill
    style['--vbiz-btn-secondary-border-color'] = userFill
    style.backgroundColor = userFill
    style.borderColor = userFill
  }
  if (userFg) {
    style['--vbiz-control-fg'] = userFg
    style['--vbiz-btn-secondary-fg'] = userFg
    style.color = userFg
  }
  return style
}

export function displayCtaChromeStyle(
  config?: DisplayFieldConfig,
  mode: ThemeMode = 'light',
  defaults?: ChromeColorDefaults,
  options?: ChromeStyleOptions
): CSSProperties | undefined {
  void defaults
  void options
  const { fill, fg } = resolveFieldModeColors(config, mode, { preferText: true })
  // Only channels the owner saved. Do NOT inject Template defaults for the other channel —
  // that made text-only overrides freeze BG and fight Global Color / Button type.
  const userFill = storedCssColor(fill)
  const userFg = storedCssColor(fg)
  if (!userFill && !userFg) return undefined
  // Exact hex from Card Settings — do not glass/outline-mix away the picked color.
  const style: CSSPropertiesWithVariables = {}
  if (userFill) {
    style['--vbiz-btn-fill'] = userFill
    style['--vbiz-btn-accent-fill'] = userFill
    style['--vbiz-btn-primary-fill'] = userFill
    style['--vbiz-btn-secondary-fill'] = userFill
    style['--vbiz-btn-secondary-border-color'] = userFill
  }
  if (userFg) {
    style['--vbiz-btn-fg'] = userFg
    style['--vbiz-btn-accent-fg'] = userFg
    style['--vbiz-btn-primary-fg'] = userFg
    style['--vbiz-btn-secondary-fg'] = userFg
  }
  return style
}

/** Mode slice of Template secondary defaults for public icon / secondary CTA chrome. */
export function secondaryChromeDefaultsForMode(
  theme: ThemeBrandColors | undefined,
  mode: ThemeMode,
  profileTemplate: 'v1' | 'v2' | 'v3' = 'v2'
): ChromeColorDefaults {
  const defaults = getFieldSecondaryThemeColorDefaults(theme, profileTemplate)
  const slice = mode === 'dark' ? defaults.dark : defaults.light
  return { bg: slice.bg, text: slice.text }
}

/** Mode slice of Template primary defaults for social / primary CTA chrome. */
export function primaryChromeDefaultsForMode(
  theme: ThemeBrandColors | undefined,
  mode: ThemeMode,
  profileTemplate: 'v1' | 'v2' | 'v3' = 'v2'
): ChromeColorDefaults {
  const defaults = getFieldThemeColorDefaults(theme, profileTemplate)
  const slice = mode === 'dark' ? defaults.dark : defaults.light
  return { bg: slice.bg, text: slice.text }
}

/**
 * Solid pill chrome for My Info Call / Text / Email.
 * Saved light/dark colors replace Global secondary for that button only.
 * When nothing is saved, omit inline paint so theme CSS (`--vbiz-btn-secondary-fill`) applies.
 * Only emit channels the owner saved — do not freeze the other channel to Template defaults.
 */
export function displayMyInfoActionChromeStyle(
  config: DisplayFieldConfig | undefined,
  mode: ThemeMode,
  defaults: { bg: string; text: string }
): CSSProperties {
  void defaults
  const { fill, fg } = resolveFieldModeColors(config, mode, { preferText: true })
  const userFill = storedCssColor(fill)
  const userFg = storedCssColor(fg)
  if (!userFill && !userFg) {
    // No owner override — public card uses theme secondary / Button type tokens.
    return {}
  }
  const style: CSSPropertiesWithVariables = { backgroundImage: 'none' }
  if (userFill) {
    style.backgroundColor = userFill
    style['--vbiz-control-fill'] = userFill
    style['--vbiz-my-info-fill'] = userFill
    style['--vbiz-btn-secondary-fill'] = userFill
  }
  if (userFg) {
    style.color = userFg
    style['--vbiz-control-fg'] = userFg
    style['--vbiz-my-info-fg'] = userFg
    style['--vbiz-btn-secondary-fg'] = userFg
  }
  return style
}

export function displayLiveAgentChromeStyle(
  config?: DisplayFieldConfig,
  mode: ThemeMode = 'light'
): CSSProperties | undefined {
  const { fill, fg } = resolveFieldModeColors(config, mode)
  if (!fill && !fg) return undefined
  const style: CSSPropertiesWithVariables = {}
  if (fill) style['--vbiz-live-agent-fill'] = fill
  if (fg) style['--vbiz-live-agent-fg'] = fg
  return style
}

/**
 * Card Settings → General. Sets scoped CSS variables on the profile root.
 * Pages Header colors apply only to section headers; `--vbiz-bg` / `--vbiz-surface`
 * still swap with dark/light. Home BG/banner come from Template → Wallpaper.
 */
export function displayGeneralRootStyle(
  settings: VCardDisplaySettings,
  mode: ThemeMode = 'light'
): CSSProperties | undefined {
  const style: CSSPropertiesWithVariables = {}
  const pagesHeader = getFieldConfig(settings, 'Pages Header')

  if (pagesHeader.visible !== false) {
    const { fill, fg } = resolveFieldModeColors(pagesHeader, mode)
    if (fg) style['--vbiz-page-header-fg'] = fg
    if (fill) style['--vbiz-page-header-fill'] = fill
  }

  const homeHeading = getFieldConfig(settings, 'Home Heading Color')
  if (homeHeading.visible !== false) {
    const { fg } = resolveFieldModeColors(homeHeading, mode, { preferText: true })
    const paint = storedCssColor(fg)
    if (paint) style['--vbiz-home-heading'] = paint
  }

  const homeDescription = getFieldConfig(settings, 'Home Description Color')
  if (homeDescription.visible !== false) {
    const { fg } = resolveFieldModeColors(homeDescription, mode, { preferText: true })
    const paint = storedCssColor(fg)
    if (paint) style['--vbiz-home-description'] = paint
  }

  return Object.keys(style).length > 0 ? style : undefined
}

export function isPagesHeaderVisible(settings: VCardDisplaySettings): boolean {
  return getFieldConfig(settings, 'Pages Header').visible !== false
}

/**
 * Card Settings → My Info → "My Info popup colors" (mobile public card popup).
 * Stored like every other field, per light/dark mode:
 * - MY_INFO_POPUP_FIELD: backgroundColor = popup background, iconColor = labels + icons + name,
 *   textColor = label data (the values).
 * - MY_INFO_POPUP_ROWS_FIELD: backgroundColor = each info row.
 * Nothing saved → the popup keeps the card's global theme colors.
 */
export const MY_INFO_POPUP_FIELD = 'MyInfo Popup Colors' as const
export const MY_INFO_POPUP_ROWS_FIELD = 'MyInfo Popup Rows' as const

function modeColors(config: DisplayFieldConfig | undefined, mode: ThemeMode) {
  if (!config) return undefined
  return mode === 'dark' ? config.dark : config.light
}

export function myInfoPopupStyle(
  popup: DisplayFieldConfig | undefined,
  rows: DisplayFieldConfig | undefined,
  mode: ThemeMode
): CSSProperties {
  const colors = modeColors(popup, mode)
  const rowColors = modeColors(rows, mode)
  const style: CSSPropertiesWithVariables = {}
  const bg = storedCssColor(colors?.backgroundColor)
  const label = storedCssColor(colors?.iconColor)
  const value = storedCssColor(colors?.textColor)
  const row = storedCssColor(rowColors?.backgroundColor)
  if (bg) style['--vbiz-modal-bg'] = bg
  if (label) style['--vbiz-my-info-label'] = label
  if (value) style['--vbiz-my-info-value'] = value
  if (row) style['--vbiz-my-info-row'] = row
  return style
}

/**
 * Card Settings → Notes Popup: colors of the public card's Notepad / Guestbook popup, per light and
 * dark mode. Stored on five display fields (three color channels each), like every other card
 * color. Nothing saved keeps the notepad's built-in paper look.
 */
export const NOTES_POPUP_FIELDS = {
  /** backgroundColor = paper, iconColor = titles + icons, textColor = description + notes text */
  popup: 'Notes Popup Colors',
  /** backgroundColor = header strip */
  header: 'Notes Popup Header',
  /** textColor = field labels */
  labels: 'Notes Popup Labels',
  /** backgroundColor = input fill, textColor = input text, iconColor = input border */
  inputs: 'Notes Popup Inputs',
  /** backgroundColor = Save button, textColor = Save button text */
  button: 'Notes Popup Button',
} as const

export function notesPopupStyle(
  field: (key: string) => DisplayFieldConfig | undefined,
  mode: ThemeMode
): CSSProperties {
  const style: CSSPropertiesWithVariables = {}
  const set = (cssVar: `--${string}`, value?: string) => {
    const color = storedCssColor(value)
    if (color) style[cssVar] = color
  }
  const popup = modeColors(field(NOTES_POPUP_FIELDS.popup), mode)
  const header = modeColors(field(NOTES_POPUP_FIELDS.header), mode)
  const labels = modeColors(field(NOTES_POPUP_FIELDS.labels), mode)
  const inputs = modeColors(field(NOTES_POPUP_FIELDS.inputs), mode)
  const button = modeColors(field(NOTES_POPUP_FIELDS.button), mode)
  set('--np-bg', popup?.backgroundColor)
  set('--np-title', popup?.iconColor)
  set('--np-desc', popup?.textColor)
  set('--np-header-bg', header?.backgroundColor)
  set('--np-label', labels?.textColor)
  set('--np-input-bg', inputs?.backgroundColor)
  set('--np-input-fg', inputs?.textColor)
  set('--np-input-border', inputs?.iconColor)
  set('--np-btn-bg', button?.backgroundColor)
  set('--np-btn-fg', button?.textColor)
  return style
}
