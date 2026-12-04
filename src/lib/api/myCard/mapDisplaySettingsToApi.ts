import { AI_ASSISTANCE_SETTING_KEY, isAiAssistanceEnabled } from '@/lib/aiAssistance'
import {
  HIDDEN_OWNER_MEDIA_SETTING_KEY,
  HIDE_OWNER_PHOTOS_SETTING_KEY,
  HIDE_OWNER_SECTIONS_SETTING_KEY,
  HIDE_OWNER_VIDEOS_SETTING_KEY,
  MEMBER_NAV_CUSTOMIZED_SETTING_KEY,
  serializeHideOwnerSections,
} from '@/lib/memberMediaVisibility'
import { seoToApiSettings } from '@/lib/seo/cardSeo'
import { mapContentMediaToApiSettings } from '@/lib/vcardContentMedia'
import { mapMyInfoToApiSettings } from '@/lib/vcardMyInfo'
import { getVCardResume, mapResumeToApiSettings } from '@/lib/vcardResume'
import { serializeTabSectionMeta, TAB_SECTION_META_SETTING_KEY } from '@/lib/vcardTabSectionMeta'
import type { VCardData, VCardExtraField, VCardTheme } from '@/types/vcard'
import type { VCardDisplaySettings } from '@/types/vcardDisplaySettings'

/** Mirrors public myCard checkbox → label maps (write path). */
export const LABEL_TO_NAV_CHECKBOX: Record<string, string> = {
  Home: 'navHome_checkbox',
  'About Me': 'aboutMeNav_checkbox',
  'Company Mission Statement': 'businessNav_checkbox',
  Resume: 'navResume_checkbox',
  Services: 'serviceNav_checkbox',
  Gallery: 'galleryNav_checkbox',
  Blog: 'blogNav_checkbox',
  Faq: 'faqNav_checkbox',
  'Public Cards': 'pCardsNav_checkbox',
  'Contact Us': 'contactNav_checkbox',
  Reviews: 'testimonialNav_checkbox',
  Calender: 'meetingNav_checkbox',
  'Certifications/Licenses': 'certificationNav_checkbox',
  'Insurance License': 'certificationNav_checkbox',
  Licensing: 'licensingNav_checkbox',
  '2D Explainer': '2dNav_checkbox',
  'Meet Our Team': 'meetOurTeamNav_checkbox',
  BBB: 'bbbNav_checkbox',
  'Department of Consumer Protection (DCP)': 'dcpNav_checkbox',
  DCP: 'dcpNav_checkbox',
  Menu: 'restaurantMenuNav_checkbox',
  'Home Solar': 'solarNav_checkbox',
  '24/h SalesPerson': 'salesPersonNav_checkbox',
  'See Product': 'seeproduct_checkbox',
  Clients: 'partnershipNav_checkbox',
  'Nav Background Color': 'bgNav_checkbox',
  Skills: 'skillsNav_checkbox',
  'Work Experience': 'experienceNav_checkbox',
  Education: 'educationNav_checkbox',
  Profile: 'profileNav_checkbox',
  'Global Connection': 'globalConnectionNav_checkbox',
  'My Info': 'myInfoNav_checkbox',
  'Content & media': 'contentMediaNav_checkbox',
  Videos: 'videoNav_checkbox',
  Post: 'blogNav_checkbox',
  'Additional Services': 'serviceNav_checkbox',
  Announcement: 'blogNav_checkbox',
  Booking: 'meetingNav_checkbox',
  Events: 'meetingNav_checkbox',
  Breakfast: 'restaurantMenuNav_checkbox',
  Lunch: 'restaurantMenuNav_checkbox',
  Dinner: 'restaurantMenuNav_checkbox',
  Inventory: 'seeproduct_checkbox',
  'Join My Team': 'meetOurTeamNav_checkbox',
  'Press/Media': 'blogNav_checkbox',
  'Property Listing': 'seeproduct_checkbox',
  'Resiliency Products': 'solarNav_checkbox',
  'Who We Are': 'aboutMeNav_checkbox',
}

const LABEL_TO_FIELD_CHECKBOX: Record<string, string> = {
  'MyInfo section Name': 'name_checkbox',
  'MyInfo Profession': 'profession_checkbox',
  'MyInfo Company': 'company_name_checkbox',
  'MyInfo Address': 'address_checkbox',
  'MyInfo Email': 'email_checkbox',
  'MyInfo Phone': 'phone_checkbox',
  'MyInfo Whatsapp': 'whatsapp_checkbox',
  'MyInfo Website': 'website_checkbox',
  Gender: 'gender_id_checkbox',
  'MyInfo Relationship Status': 'marital_status_checkbox',
  'About Me': 'about_checkbox',
  'Save Contact': 'save_contact_checkbox',
  'Save to Wallet': 'save_to_wallet_checkbox',
  'Share Btn': 'share_checkbox',
  Share: 'share_checkbox',
  'My Info Btn': 'my_info_checkbox',
  'My vCard Btn': 'my_vcard_checkbox',
  'Your QR Code': 'my_vcard_checkbox',
  'Theme Toggle': 'theme_toggle_checkbox',
  'Get your VCard Now': 'get_vcard_now_checkbox',
  'Home Page BG Color': 'home_page_bg_checkbox',
  'Home Page Banner Color': 'home_page_banner_checkbox',
  'Home Heading Color': 'home_heading_color_checkbox',
  'Home Description Color': 'home_description_color_checkbox',
  FaceBook: 'facebook_checkbox',
  Twitter: 'twitter_checkbox',
  Instagram: 'instagram_checkbox',
  TikTok: 'tiktok_checkbox',
  Youtube: 'youtube_checkbox',
  LinkedIn: 'linkedin_checkbox',
  Pinterest: 'pinterest_checkbox',
  Rumble: 'rumble_checkbox',
  Truth: 'truth_checkbox',
  'Intro vCard Video': 'profile_video_checkbox',
  'Intro YouTube vCard Video Link': 'profile_video_link_checkbox',
  'Background Video/Image': 'background_video_checkbox',
  'Profile Image/Video': 'profile_image_checkbox',
  'Background Music': 'background_music_checkbox',
  'YouTube Background Music Link': 'background_music_link_checkbox',
  'Repeat Background Music': 'repeat_bg_music_checkbox',
  'Pages Header': 'pageHeader_checkbox',
  'Vcard View Counter': 'viewCounter_checkbox',
  Language: 'language_checkbox',
  CRM: 'crm_checkbox',
  Website: 'website_link_checkbox',
  'Profession Icon': 'professionIcon_checkbox',
  'Company/Office Icon': 'company_nameIcon_checkbox',
  'My Info Website Icon': 'websiteIcon_checkbox',
}

const CUSTOM_VALUE_SETTING_KEYS: Record<string, string> = {
  'Intro vCard Video': 'intro_video_url',
  'Background Video/Image': 'background_media_url',
  'Profile Image/Video': 'profile_media_url',
  'Company/Office Icon': 'company_icon_url',
  'Background Music': 'background_music_file_url',
  'YouTube Background Music Link': 'background_music_url',
  'Intro YouTube vCard Video Link': 'intro_youtube_url',
}

export const EXTRA_FIELDS_SETTING_KEY = 'extra_fields_json'
export const GAME_IDS_SETTING_KEY = 'game_ids_json'
export const DISPLAY_SETTINGS_SETTING_KEY = 'display_settings_json'
export const THEME_SETTING_KEY = 'theme_json'
export const CUSTOM_TABS_SETTING_KEY = 'custom_tabs_json'
export const TAB_LABEL_OVERRIDES_SETTING_KEY = 'tab_label_overrides_json'

function checkboxValue(visible: boolean | undefined): string {
  return visible === false ? '0' : '1'
}

function isPersistableMediaUrl(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || trimmed.startsWith('blob:')) return false
  return true
}

/**
 * Convert editor `displaySettings` into backend `Setting` key/value rows
 * (checkbox toggles + a full JSON snapshot for round-trip).
 */
export function mapDisplaySettingsToApiSettings(
  displaySettings: VCardDisplaySettings | undefined
): Record<string, string> {
  const settings: Record<string, string> = {}
  if (!displaySettings) return settings

  settings[DISPLAY_SETTINGS_SETTING_KEY] = JSON.stringify(displaySettings)

  for (const [label, field] of Object.entries(displaySettings.fields || {})) {
    const navKey = LABEL_TO_NAV_CHECKBOX[label]
    if (navKey) settings[navKey] = checkboxValue(field.visible)

    const fieldKey = LABEL_TO_FIELD_CHECKBOX[label]
    if (fieldKey) settings[fieldKey] = checkboxValue(field.visible)

    const customKey = CUSTOM_VALUE_SETTING_KEYS[label]
    if (!customKey || !Object.prototype.hasOwnProperty.call(field, 'customValue')) continue
    const custom = field.customValue?.trim() || ''
    // A blob preview is not a saved file — leave the stored URL alone until upload finishes.
    if (custom.startsWith('blob:')) continue
    // Empty must be stored. Hydrate treats a leftover setting URL as the source of truth
    // and would put a removed Home Media / Media & Profile image back on the next save.
    settings[customKey] = isPersistableMediaUrl(custom) ? custom : ''
  }

  // Compat: public MyCard historically reads bg_video_checkbox
  if (settings.background_video_checkbox !== undefined) {
    settings.bg_video_checkbox = settings.background_video_checkbox
  }

  // Keep gallery/portfolio nav keys in sync
  if (settings.galleryNav_checkbox !== undefined) {
    settings.portfolioNav_checkbox = settings.galleryNav_checkbox
  }

  // Keep Videos nav keys in sync (legacy videoLinksNav used to mean Video Links)
  if (settings.videoNav_checkbox !== undefined) {
    settings.videoLinksNav_checkbox = settings.videoNav_checkbox
  }

  return settings
}

export const EXTRA_FIELD_ICON_OPTIONS = [
  { value: 'Link', label: '🔗 Link' },
  { value: 'Phone', label: '📱 Phone' },
  { value: 'Mail', label: '✉️ Mail' },
  { value: 'Location', label: '📍 Location' },
  { value: 'License', label: '🪪 License' },
  { value: 'Website', label: '🌐 Website' },
  { value: 'WhatsApp', label: '💬 WhatsApp' },
  { value: 'Company', label: '🏢 Company' },
  { value: 'User', label: '👤 User' },
  { value: 'Calendar', label: '📅 Calendar' },
  { value: 'Award', label: '🏆 Award' },
  { value: 'Id', label: '#️⃣ ID' },
] as const

const EXTRA_FIELD_ICONS = EXTRA_FIELD_ICON_OPTIONS.map((option) => option.value)

export function normalizeExtraFieldIcon(icon: unknown): string {
  const raw = String(icon ?? '').trim()
  if (!raw) return 'Link'
  if ((EXTRA_FIELD_ICONS as readonly string[]).includes(raw)) return raw
  const lower = raw.toLowerCase()
  if (lower.includes('licen')) return 'License'
  if (lower.includes('whatsapp')) return 'WhatsApp'
  if (lower.includes('phone') || lower.includes('tel')) return 'Phone'
  if (lower.includes('mail')) return 'Mail'
  if (lower.includes('location') || lower.includes('map') || lower.includes('pin')) return 'Location'
  if (lower.includes('company') || lower.includes('office') || lower.includes('building')) return 'Company'
  if (lower.includes('user') || lower.includes('person')) return 'User'
  if (lower.includes('calendar') || lower.includes('date')) return 'Calendar'
  if (lower.includes('award') || lower.includes('certificate') || lower.includes('badge')) return 'Award'
  if (lower.includes('website') || lower.includes('globe')) return 'Website'
  if (lower === 'id' || lower.includes('hash')) return 'Id'
  return 'Link'
}

/** Keep empty rows so Extra Fields drafts survive autosave and reload. */
export function parseExtraFieldsJson(raw?: string | null): VCardExtraField[] {
  if (!raw?.trim()) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((row, index): VCardExtraField | null => {
        if (!row || typeof row !== 'object' || Array.isArray(row)) return null
        const record = row as Record<string, unknown>
        const id = typeof record.id === 'string' && record.id.trim() ? record.id.trim() : `extra_${index}`
        const name = typeof record.name === 'string' ? record.name : typeof record.key === 'string' ? record.key : ''
        const value = typeof record.value === 'string' ? record.value : ''
        return {
          id,
          icon: normalizeExtraFieldIcon(record.icon ?? record.css_class),
          name,
          value,
        }
      })
      .filter((row): row is VCardExtraField => row !== null)
  } catch {
    return []
  }
}

export function mapExtraFieldsToApiSettings(extraFields: VCardExtraField[] | undefined): Record<string, string> {
  if (!extraFields) return {}
  return { [EXTRA_FIELDS_SETTING_KEY]: JSON.stringify(extraFields) }
}

const GAME_ID_KEYS = ['steam', 'psn', 'xbox', 'switch', 'epic', 'discord'] as const

/** Parse persisted game IDs from settings JSON. */
export function parseGameIdsJson(raw?: string | null): Record<string, string> {
  if (!raw?.trim()) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const record = parsed as Record<string, unknown>
    const games: Record<string, string> = {}
    for (const key of GAME_ID_KEYS) {
      const value = record[key]
      if (typeof value === 'string' && value.trim()) games[key] = value.trim()
    }
    return games
  } catch {
    return {}
  }
}

export function mapGameIdsToApiSettings(games: Record<string, string> | undefined): Record<string, string> {
  const normalized: Record<string, string> = {}
  for (const key of GAME_ID_KEYS) {
    const value = games?.[key]?.trim() ?? ''
    if (value) normalized[key] = value
  }
  return { [GAME_IDS_SETTING_KEY]: JSON.stringify(normalized) }
}

export function mapThemeToApiSettings(data: Pick<VCardData, 'theme'>): Record<string, string> {
  if (!data.theme) return {}
  return { [THEME_SETTING_KEY]: JSON.stringify(data.theme) }
}

function mapCustomTabsToApiSettings(data: VCardData): Record<string, string> {
  const tabs = (data.customTabs || []).map((tab) => {
    const { corporateOwned: _tabOwned, items, ...tabRest } = tab
    return {
      ...tabRest,
      items: (items || []).map((item) => {
        const { corporateOwned: _owned, ...rest } = item
        return rest
      }),
    }
  })
  const settings: Record<string, string> = {
    [CUSTOM_TABS_SETTING_KEY]: JSON.stringify(tabs),
    [TAB_LABEL_OVERRIDES_SETTING_KEY]: JSON.stringify(data.tabLabelOverrides || {}),
  }
  return settings
}

/** Parse persisted `theme_json` setting back into a partial theme. */
export function parseThemeJson(raw?: string | null): Partial<VCardTheme> | null {
  if (!raw?.trim()) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const theme = parsed as Partial<VCardTheme>
    return {
      ...(typeof theme.primaryColor === 'string' ? { primaryColor: theme.primaryColor } : {}),
      ...(typeof theme.secondaryColor === 'string' ? { secondaryColor: theme.secondaryColor } : {}),
      ...(typeof theme.accentColor === 'string' ? { accentColor: theme.accentColor } : {}),
      ...(typeof theme.darkMode === 'boolean' ? { darkMode: theme.darkMode } : {}),
      ...(typeof theme.fontFamily === 'string' && theme.fontFamily.trim()
        ? { fontFamily: theme.fontFamily.trim() }
        : {}),
    }
  } catch {
    return null
  }
}

/** Merge all persistable editor settings into one `settings` map for PATCH /profiles/:id. */
export function mapVCardEditorSettingsPayload(data: VCardData): Record<string, string> {
  return {
    ...mapDisplaySettingsToApiSettings(data.displaySettings),
    ...mapExtraFieldsToApiSettings(data.extraFields),
    ...mapGameIdsToApiSettings(data.social?.games),
    ...mapThemeToApiSettings(data),
    ...mapCustomTabsToApiSettings(data),
    [TAB_SECTION_META_SETTING_KEY]: serializeTabSectionMeta(data.tabSectionMeta),
    ...mapMyInfoToApiSettings(data.myInfo, data.personal),
    ...mapResumeToApiSettings(getVCardResume(data)),
    ...mapContentMediaToApiSettings(data.contentMedia),
    ...seoToApiSettings(data.seo),
    [AI_ASSISTANCE_SETTING_KEY]: isAiAssistanceEnabled(data.aiAssistanceEnabled) ? '1' : '0',
    [HIDE_OWNER_PHOTOS_SETTING_KEY]: data.hideOwnerPhotos ? '1' : '0',
    [HIDE_OWNER_VIDEOS_SETTING_KEY]: data.hideOwnerVideos ? '1' : '0',
    [HIDE_OWNER_SECTIONS_SETTING_KEY]: serializeHideOwnerSections(data.hideOwnerSections),
    [HIDDEN_OWNER_MEDIA_SETTING_KEY]: JSON.stringify(data.hiddenOwnerMedia || { photos: [], videos: [] }),
    [MEMBER_NAV_CUSTOMIZED_SETTING_KEY]: data.memberNavCustomized ? '1' : '0',
  }
}

type CorporateSharedSettingsSource = Pick<VCardData, 'customTabs' | 'tabLabelOverrides' | 'tabSectionMeta'>

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null)
}

/**
 * Drop unchanged *shared* tab chrome so a stale editor cannot overwrite sibling cards.
 * Personal info, Socials & Games, Card Settings (General/Home/SEO/Template/Integration),
 * and About Me are per-card and are left alone.
 */
export function omitUnchangedCorporateSharedSettings(
  settings: Record<string, string>,
  current: CorporateSharedSettingsSource,
  saved: CorporateSharedSettingsSource | null | undefined
): Record<string, string> {
  if (!saved) return settings
  const next = { ...settings }
  if (sameJson(current.customTabs || [], saved.customTabs || [])) delete next[CUSTOM_TABS_SETTING_KEY]
  if (sameJson(current.tabLabelOverrides || {}, saved.tabLabelOverrides || {})) {
    delete next[TAB_LABEL_OVERRIDES_SETTING_KEY]
  }
  if (sameJson(current.tabSectionMeta || {}, saved.tabSectionMeta || {})) {
    delete next[TAB_SECTION_META_SETTING_KEY]
  }
  return next
}
