import { AI_ASSISTANCE_SETTING_KEY, isAiAssistanceEnabled } from '@/lib/aiAssistance'
import {
  hydrateDisplaySettingsFromProfile,
  latestProfileMediaAttachmentUrl,
  settingsRowsToMap,
} from '@/lib/api/myCard/hydrateDisplaySettingsFromProfile'
import {
  CUSTOM_TABS_SETTING_KEY,
  EXTRA_FIELDS_SETTING_KEY,
  GAME_IDS_SETTING_KEY,
  mapVCardEditorSettingsPayload,
  parseExtraFieldsJson,
  parseGameIdsJson,
  parseThemeJson,
  TAB_LABEL_OVERRIDES_SETTING_KEY,
  THEME_SETTING_KEY,
} from '@/lib/api/myCard/mapDisplaySettingsToApi'
import {
  adjustLifecycleTotal,
  nextDraftFlag,
  queryLifecycle,
  shouldInsertIntoLifecycleList,
  shouldRemoveFromLifecycleList,
} from '@/lib/cardLifecycleCache'
import { resolveCardStatus } from '@/lib/cardStatus'
import { readOptionalMediaFrame } from '@/lib/media/profileMediaFrame'
import { detectPortfolioType, isVideoUrl } from '@/lib/mediaUrl'
import {
  HIDDEN_OWNER_MEDIA_SETTING_KEY,
  HIDE_OWNER_PHOTOS_SETTING_KEY,
  HIDE_OWNER_SECTIONS_SETTING_KEY,
  HIDE_OWNER_VIDEOS_SETTING_KEY,
  isHideOwnerMediaSetting,
  MEMBER_NAV_CUSTOMIZED_SETTING_KEY,
  parseHiddenOwnerMedia,
  parseHideOwnerSections,
} from '@/lib/memberMediaVisibility'
import { parseSeoSettings } from '@/lib/seo/cardSeo'
import { getStaticProfileTheme } from '@/lib/staticProfileThemes'
import { applyEditorSettingsToThemeConfig, hasDynamicTheme, resolveCardThemeConfig } from '@/lib/theme/resolveCardTheme'
import { MY_INFO_SETTING_KEY, parseMyInfoJson } from '@/lib/vcardMyInfo'
import { skillTagsToGroups } from '@/lib/vcardSkills'
import { parseTabSectionMeta, TAB_SECTION_META_SETTING_KEY } from '@/lib/vcardTabSectionMeta'
import { api } from '@/redux/api/api'
import type { AdminProfileRow } from '@/redux/features/adminProfiles/adminProfiles.api'
import { patchItem as patchAdminVCardsListItem } from '@/redux/features/adminVCardsList/adminVCardsList.slice'
import { updateVCard } from '@/redux/features/vcards/vcards.slice'
import type { VCardCustomTab, VCardData, VCardFaqEntry, VCardGeneralPost, VCardRecord } from '@/types/vcard'
import { createDefaultVCardData } from '@/types/vcard'

export type SmsQuotaAlert = {
  profileId: string
  highlighted: true
  used: number
  limit: number
  remaining: number
  monthKey: string
}

export type CardChangeHealth = {
  tabs: number
  services: number
  faqs: number
  gallery: number
  portfolio: number
  blogs: number
  reviews: number
  education: number
  experience: number
  aboutMe: number
  avatar: number
}

export type CardTabCount = {
  id: string
  label: string
  count: number
  empty: boolean
  /** Present only on tabs whose items carry an image. */
  withImage?: number
  withoutImage?: number
}

export type CardMediaSlot = {
  id: 'avatar' | 'intro' | 'background'
  label: string
  kind: 'image' | 'video' | 'none'
}

export type CardDailyBackupSummary = {
  id: string
  backupDate: string
  tabCount: number
  tabs: CardTabCount[]
  personalMedia?: CardMediaSlot[]
}

export type CardChangeRestoreResult = {
  restored: boolean
  id: string
  /** Media files in the snapshot that were missing in S3 and recovered from versions. */
  media?: { checked: number; recovered: number; unrecoverable: string[] }
}

/** One image/video on a card, with the tab and item it belongs to. */
export type CardMediaItem = {
  url: string
  key: string
  area: string
  label: string | null
  status: 'ok' | 'missing' | 'pending' | 'recovered' | 'unknown'
  reason?: string | null
  uploadedFor?: { profileId: string | null; area: string | null } | null
}

export type CardMediaRepairResult = {
  checked: number
  recovered: string[]
  unrecoverable: Array<{ url: string; reason: string; area?: string; label?: string | null }>
  items?: CardMediaItem[]
}

export type CardChangeHistoryItem = {
  id: string
  /** Short 7-digit change id for support / restore (e.g. 4829173). */
  changeCode?: string
  area: string
  areaLabel: string
  action: string
  summary: string
  actorName: string
  actorRoleLabel: string
  actorEmail?: string
  device: string
  location: string
  ip?: string
  country?: string
  countryName?: string
  health?: CardChangeHealth | null
  healthLabel?: string
  /** Linked corporate sync attribution (source card that caused this update). */
  syncSourceProfileId?: string
  syncSourceSlug?: string
  syncSourceName?: string
  syncScope?: string
  syncTargetCount?: number | null
  canRestore: boolean
  restoreExpired: boolean
  restoredAt: string | null
  createdAt: string
  expiresAt: string | null
}

export type ApiProfile = {
  id: string
  slug: string | null
  name: string
  email: string
  phone?: string | null
  whatsapp?: string | null
  website?: string | null
  companyName?: string | null
  designation?: string | null
  about?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  zipCode?: string | null
  avatar?: string | null
  addresses?: Array<{
    id?: string
    line1?: string | null
    zipCode?: string | null
    isPrimary?: boolean
  }>
  prof?: string | null
  dob?: string | null
  template?: string
  isPublic?: boolean
  isListed?: boolean
  isDraft?: boolean
  viewCount?: number
  clickCount?: number
  saveCount?: number
  shareCount?: number
  socialClicks?: Array<{ channel: string; label: string; clickCount: number }>
  userId?: string | null
  companyUserId?: string | null
  /** True only for a corporate team member card. Single cards and the owner card are false. */
  corporateMemberCard?: boolean
  createdById?: string | null
  user?: { id?: string; name?: string | null; email?: string; role?: string | null } | null
  companyUser?: { id?: string; name?: string | null; role?: string | null } | null
  createdBy?: { id?: string; name?: string | null; role?: string | null } | null
  createdAt?: string
  updatedAt?: string
  facebook?: string | null
  instagram?: string | null
  twitter?: string | null
  tiktok?: string | null
  youtube?: string | null
  linkedin?: string | null
  rumble?: string | null
  truth?: string | null
  pinterest?: string | null
  status?: { id?: string; name?: string | null } | null
  gender?: { id?: string; name?: string | null } | null
  maritalStatus?: { id?: string; name?: string | null } | null
  education?: Array<{
    id: string
    institute?: string | null
    degree?: string | null
    fromDate?: string | null
    toDate?: string | null
    tillNow?: boolean
    corporateOwned?: boolean
  }>
  experiences?: Array<{
    id: string
    company?: string | null
    jobTitle?: string | null
    description?: string | null
    fromDate?: string | null
    toDate?: string | null
    tillNow?: boolean
    corporateOwned?: boolean
  }>
  services?: Array<{
    id: string
    title?: string | null
    description?: string | null
    imageUrl?: string | null
    mediaFrame?: unknown
    reviewUrl?: string | null
    status?: number | null
    corporateOwned?: boolean
  }>
  portfolios?: Array<{
    id: string
    title?: string | null
    description?: string | null
    url?: string | null
    imageUrl?: string | null
    featuredImage?: string | null
    mediaFrame?: unknown
    metas?: unknown
    status?: number | string | null
    corporateOwned?: boolean
  }>
  galleries?: Array<{
    id: string
    title?: string | null
    description?: string | null
    url?: string | null
    featuredImage?: string | null
    mediaFrame?: unknown
    metas?: unknown
    status?: string | null
  }>
  reviews?: Array<{
    id: string
    author?: string | null
    text?: string | null
    rating?: number | null
    status?: number | null
    imageUrl?: string | null
    mediaFrame?: unknown
    reviewUrl?: string | null
    corporateOwned?: boolean
  }>
  skillTags?: Array<{
    id: string
    name?: string | null
    level?: string | null
    corporateOwned?: boolean
  }>
  socialLinks?: Array<{ id: string; name?: string | null; url?: string | null; icon?: string | null }>
  profileSettings?: {
    profileTemplate?: string
    layoutStyle?: string | null
    buttonStyle?: string | null
    cornerStyle?: string | null
    buttonShadow?: string | null
    buttonType?: string | null
    themeConfig?: unknown
  } | null
  /** Legacy / top-level theme config mirror when present on profile payloads. */
  themeConfig?: unknown
  settings?: Array<{ key: string; value: string | null }>
  attachments?: Array<{
    url?: string | null
    path?: string | null
    fileUrl?: string | null
    docName?: string | null
    attachmentType?: { name?: string | null } | null
  }>
}

export type ApiPost = {
  id: string
  corporateOwned?: boolean
  title?: string | null
  description?: string | null
  url?: string | null
  featuredImage?: string | null
  mediaFrame?: unknown
  status?: string | null
  sortOrder?: number | null
  postType?: { id?: string; name?: string | null; title?: string | null } | null
  metas?: Array<{ metaKey: string; metaValue: string | null }>
  attachments?: Array<{
    id?: string
    docName?: string | null
    url?: string | null
    mimeType?: string | null
  }>
  createdAt?: string
  updatedAt?: string
  category?: string | null
  date?: string | null
  tabKey?: string
}

/** Normalize Blog / TabItem API rows into the ApiPost shape used by editor sync mappers. */
export function normalizeDirectItemToApiPost(row: ApiPost | null | undefined): ApiPost {
  if (!row) return { id: '' }
  const metasObj =
    row.metas && !Array.isArray(row.metas) && typeof row.metas === 'object'
      ? (row.metas as unknown as Record<string, string>)
      : null
  const metasArray = Array.isArray(row.metas)
    ? row.metas
    : metasObj
      ? Object.entries(metasObj).map(([metaKey, metaValue]) => ({
          metaKey,
          metaValue: metaValue ?? null,
        }))
      : [
          ...(row.category ? [{ metaKey: 'category', metaValue: row.category }] : []),
          ...(row.date ? [{ metaKey: 'date', metaValue: row.date }] : []),
        ]
  return {
    ...row,
    metas: metasArray,
  }
}

export type PostDocumentPayload = {
  url: string
  name?: string
  type?: string
}

type Envelope<T> = { success: boolean; data: T; message?: string; totalDoc?: number }

export type DashboardSocialChannel =
  | 'facebook'
  | 'twitter'
  | 'instagram'
  | 'whatsapp'
  | 'linkedin'
  | 'youtube'
  | 'tiktok'
  | 'truth'
  | 'rumble'
  | 'pinterest'
  | 'website'

export type DashboardPeriod = 'all' | '7' | '30' | '90'

export type DashboardStats = {
  cards: number
  activeCards?: number
  totalViews: number
  viewsLast30Days: number
  contactsLast30Days: number
  notesLast30Days: number
  guestsLast30Days: number
  /** Guest contact saves (GuestUserData) for the selected period — matches /profiles/contacts list. */
  contactSaves: number
  uniqueViews?: number
  shares?: number
  period?: DashboardPeriod
  visitsChart: {
    total: number
    trendPercent: number
    points: Array<{ name: string; total: number }>
  }
  socialChannels: Array<{
    channel: DashboardSocialChannel
    label: string
    count: number
    trendPercent: number
  }>
  recentEngagement: Array<{
    id: string
    event: string
    viewer: string
    time: string
    platform: string
    createdAt: string
  }>
  profiles?: Array<{
    id: string
    name: string
    slug: string
    viewCount: number
    services: number
    portfolios: number
    posts: number
  }>
}

export type DashboardStatsQuery = {
  period?: DashboardPeriod
  scope?: 'created'
}

export type ProfilesListQuery = {
  /** created = cards I created; owned = only cards I directly own (also for admins). */
  scope?: 'created' | 'owned'
  q?: string
  status?: 'all' | 'active' | 'inactive' | 'paused' | 'suspended' | 'draft'
  sortBy?: 'createdAt' | 'updatedAt' | 'name' | 'viewCount'
  sortDir?: 'asc' | 'desc'
  skip?: number
  limit?: number
}

export type WeeklyEngagementQuery = {
  scope?: 'created'
  profileId?: string
}

export type ProfileContact = {
  id: string
  name?: string | null
  email?: string | null
  phone?: string | null
  message?: string | null
  createdAt?: string
  profile?: { id?: string; name?: string | null; slug?: string | null } | null
  source?: 'guest_save' | 'contact' | 'note'
  privateNotes?: string
  lastReply?: string
  lastReplyAt?: string
}

export type ContactsListQuery = {
  profileId?: string
  skip?: number
  limit?: number
  source?: 'guest_save' | 'note' | 'all'
}

export type ContactsPage = {
  items: ProfileContact[]
  total: number
  skip: number
  limit: number
  hasMore: boolean
}

export type TeamNotice = {
  id: string
  text: string
  type: 'broadcast' | 'system' | 'info' | 'warning' | 'success'
  audience: 'all' | 'savers'
  targetCardId?: string
  recipientCount?: number
  createdAt: string
  status?: string
}

export type SocialClicksByCardRow = {
  profileId: string
  channels: LiveSocialClickRow[]
}

export type SocialClicksQuery = {
  profileId?: string
  scope?: 'created'
}

export type CardCapacity = {
  limit: number | null
  used: number
  remaining: number | null
  canCreate: boolean
  /** Linked corporate team member: create and duplicate stay off. */
  memberLocked?: boolean
}

export type OwnerPackageFeature = {
  id?: string
  featureKey: string
  featureValue?: string | null
}

export type OwnerPackage = {
  id: string
  name: string
  slug?: string | null
  description?: string | null
  monthlyPrice: number
  yearlyPrice: number
  signupFeeCents?: number
  sortOrder?: number
  features?: OwnerPackageFeature[]
  ownerMode?: 'single' | 'corporate'
}

export type OwnerSubscription = {
  id: string
  packageId?: string | null
  endsAt?: string | null
  provider?: string | null
  stripeStatus?: string | null
  createdAt: string
  package?: OwnerPackage | null
}

export type PackageAccessMap = {
  allow_ai_assistance: boolean
  allow_canva: boolean
  allow_push_notification: boolean
  allow_email_notification: boolean
  allow_support_ticket: boolean
  allow_auto_card_builder: boolean
  allow_seo: boolean
  allow_crm: boolean
}

export type EffectiveEntitlements = {
  source: 'staff' | 'subscription' | 'none'
  ownerMode: 'single' | 'corporate' | null
  backOffice?: 'single' | 'corporate' | 'admin' | null
  packageId: string | null
  packageSlug: string | null
  packageName: string | null
  subscriptionId: string | null
  subscriptionActive: boolean
  subscriptionStatus?: 'active' | 'pending_payment' | 'inactive'
  access: PackageAccessMap
  features?: { featureKey: string; featureValue: string | null; unlimited: boolean }[]
  limits: {
    maxCards: number | null
    packageMaxCards: number | null
    maxSocialLinks: number | null
    maxExtraFields: number | null
    maxFileSizeMb: number | null
  }
  overrides: { featureKey: string; featureValue: string | null }[]
  cardCapacity?: { limit: number | null; used: number | null; remaining: number | null } | null
}

export type ProfilesListResult = {
  items: ApiProfile[]
  total: number
  capacity: CardCapacity
}

export type DashboardEngagementRow = {
  id: string
  event: string
  viewer: string
  time: string
  platform: string
  createdAt: string
}

export type DashboardEngagementPage = {
  items: DashboardEngagementRow[]
  total: number
  skip: number
  limit: number
}

export type DashboardEngagementQuery = {
  skip?: number
  limit?: number
  profileId?: string
  eventType?: string
}

export type DashboardSummary = {
  stats: DashboardStats
  recentEngagement: DashboardEngagementPage
  contactsPreview: ProfileContact[]
  socialClicks?: LiveSocialClickRow[]
  socialClicksByCard?: SocialClicksByCardRow[]
}

/** Shared RTK options for overview dashboards: reuse cache, skip focus refetch. */
export const dashboardOverviewQueryOptions = {
  refetchOnFocus: false as const,
  refetchOnReconnect: true as const,
  refetchOnMountOrArgChange: 30,
}

export type LiveSocialClickRow = {
  label: string
  channel: string
  clickCount: number
}

export type WeeklyEngagementDay = {
  day: string
  fullDay: string
  views: number
  clicks: number
  ctr: number
}

export type WeeklyEngagement = {
  days: WeeklyEngagementDay[]
  totals: { views: number; clicks: number; avgCtr: number }
  profileName: string
}

export type ConsolidatedEngagementSeries = {
  key: string
  label: string
  color: string
}

export type ConsolidatedEngagementMonth = {
  name: string
  total: number
  [seriesKey: string]: string | number
}

export type ConsolidatedEngagement = {
  months: ConsolidatedEngagementMonth[]
  series: ConsolidatedEngagementSeries[]
}

export type ConsolidatedEngagementQuery = {
  scope?: 'created'
}

export const BLOG_POST_TYPE = 'blog'
export const FAQ_POST_TYPE = 'Faq'

const templateToAppearance = (template?: string) => {
  if (template === 'dynamic' || template === 'v1') return 'v1' as const
  if (template === 'classic' || template === 'v2') return 'v2' as const
  return 'v3' as const
}

function metaMap(metas?: ApiPost['metas']): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of metas || []) {
    if (m.metaKey) out[m.metaKey] = m.metaValue ?? ''
  }
  return out
}

const CORPORATE_OWNED_IDS_SETTING_KEY = 'corporate_owned_ids_json'

function parseCorporateOwnedIdSet(raw: string | undefined, model: string): Set<string> {
  if (!raw?.trim()) return new Set()
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Set()
    const ids = (parsed as Record<string, unknown>)[model]
    if (!Array.isArray(ids)) return new Set()
    return new Set(ids.filter((id): id is string => typeof id === 'string' && Boolean(id.trim())))
  } catch {
    return new Set()
  }
}

function parseCustomTabs(
  raw: string | undefined,
  ownedTabIds: ReadonlySet<string> = new Set(),
  ownedItemIds: ReadonlySet<string> = new Set()
): VCardCustomTab[] {
  if (!raw?.trim()) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((tab): tab is Partial<VCardCustomTab> => Boolean(tab && typeof tab === 'object'))
      .map((tab) => {
        const id = typeof tab.id === 'string' ? tab.id : ''
        const key = typeof tab.key === 'string' && tab.key.trim() ? tab.key.trim() : undefined
        return {
          id,
          ...(key ? { key } : {}),
          label: typeof tab.label === 'string' && tab.label.trim() ? tab.label : 'Custom tab',
          corporateOwned: Boolean((id && ownedTabIds.has(id)) || (key && ownedTabIds.has(key))),
          items: Array.isArray(tab.items)
            ? (tab.items as unknown[]).map((rawItem) => {
                const item = (rawItem && typeof rawItem === 'object' ? rawItem : {}) as Record<string, unknown>
                const itemId = typeof item.id === 'string' ? item.id : ''
                return {
                  id: itemId,
                  title: typeof item.title === 'string' ? item.title : '',
                  description: typeof item.description === 'string' ? item.description : '',
                  url: typeof item.url === 'string' ? item.url : '',
                  mediaUrl: typeof item.mediaUrl === 'string' ? item.mediaUrl : '',
                  mediaFrame: readOptionalMediaFrame(item.mediaFrame),
                  mediaName: typeof item.mediaName === 'string' ? item.mediaName : '',
                  mediaKind: item.mediaKind as VCardCustomTab['items'][number]['mediaKind'],
                  gallery: Array.isArray(item.gallery) ? item.gallery : [],
                  active: item.active !== false,
                  corporateOwned: Boolean(itemId && ownedItemIds.has(itemId)),
                }
              })
            : [],
        }
      })
      .filter((tab) => Boolean(tab.id.trim()))
  } catch {
    return []
  }
}

function parseTabLabelOverrides(raw?: string): Record<string, string> {
  if (!raw?.trim()) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(
      Object.entries(parsed)
        .map(([id, label]) => [id, typeof label === 'string' ? label.trim() : ''] as const)
        .filter(([, label]) => Boolean(label))
    )
  } catch {
    return {}
  }
}

/** Normalize API date/datetime to `yyyy-MM-dd` for `<input type="date">`. */
export function toDateInputValue(value?: string | null): string {
  if (!value) return ''
  const trimmed = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10)
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return ''
  const y = parsed.getUTCFullYear()
  const m = String(parsed.getUTCMonth() + 1).padStart(2, '0')
  const d = String(parsed.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function mapApiPostsToGeneralPosts(posts: ApiPost[]): VCardGeneralPost[] {
  return posts.map((p) => {
    const metas = metaMap(p.metas)
    return {
      id: p.id,
      clientKey: p.id,
      category: metas.category || p.category || '',
      title: p.title || '',
      description: p.description || '',
      customUrl: p.url || '',
      featuredImage: p.featuredImage || '',
      mediaFrame: readOptionalMediaFrame(p.mediaFrame),
      date: toDateInputValue(metas.date || p.date || (p.createdAt ? String(p.createdAt) : '')),
      active: p.status !== '0' && p.status !== 'false',
      corporateOwned: Boolean(p.corporateOwned),
    }
  })
}

export function mapApiPostsToFaqs(posts: ApiPost[]): VCardFaqEntry[] {
  return posts.map((p) => ({
    id: p.id,
    clientKey: p.id,
    question: p.title || '',
    answer: p.description || '',
    featuredImage: p.featuredImage || '',
    mediaFrame: readOptionalMediaFrame(p.mediaFrame),
    url: p.url || '',
    active: p.status !== '0' && p.status !== 'false',
    corporateOwned: Boolean(p.corporateOwned),
  }))
}

function stripCorporateOwnedFlags(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripCorporateOwnedFlags)
  if (!value || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (key === 'corporateOwned') continue
    out[key] = stripCorporateOwnedFlags(child)
  }
  return out
}

/** Single and corporate owner cards: no owner-content locks and no member hide settings. */
function withoutCorporateMemberState<T extends VCardData>(data: T): T {
  return {
    ...(stripCorporateOwnedFlags(data) as T),
    hideOwnerPhotos: false,
    hideOwnerVideos: false,
    hideOwnerSections: {},
    hiddenOwnerMedia: { photos: [], videos: [] },
  }
}

export function mapApiProfileToVCardRecord(profile: ApiProfile): VCardRecord {
  const {
    displaySettings,
    avatarImageUrl: hydratedAvatarUrl,
    backgroundImageUrl,
    explainerVideoUrl,
  } = hydrateDisplaySettingsFromProfile({
    settings: profile.settings,
    attachments: profile.attachments,
    avatar: profile.avatar,
    slug: profile.slug,
  })
  const avatarImageUrl = latestProfileMediaAttachmentUrl(profile.attachments) || hydratedAvatarUrl
  const settingsMap = settingsRowsToMap(profile.settings)
  const profileTemplate = templateToAppearance(profile.profileSettings?.profileTemplate || profile.template)
  const rawThemeConfig = profile.profileSettings?.themeConfig ?? profile.themeConfig
  const themeConfig = hasDynamicTheme(rawThemeConfig)
    ? resolveCardThemeConfig(rawThemeConfig, profileTemplate)
    : undefined
  const staticTheme = getStaticProfileTheme(profileTemplate)
  const savedTheme = parseThemeJson(settingsMap[THEME_SETTING_KEY])
  const customTabs = parseCustomTabs(
    settingsMap[CUSTOM_TABS_SETTING_KEY],
    parseCorporateOwnedIdSet(settingsMap[CORPORATE_OWNED_IDS_SETTING_KEY], 'customTab'),
    parseCorporateOwnedIdSet(settingsMap[CORPORATE_OWNED_IDS_SETTING_KEY], 'customTabItem')
  )
  const extraFields = parseExtraFieldsJson(settingsMap[EXTRA_FIELDS_SETTING_KEY])
  const gameIds = parseGameIdsJson(settingsMap[GAME_IDS_SETTING_KEY])
  const tabLabelOverrides = parseTabLabelOverrides(settingsMap[TAB_LABEL_OVERRIDES_SETTING_KEY])
  const tabSectionMeta = parseTabSectionMeta(settingsMap[TAB_SECTION_META_SETTING_KEY])
  const theme = {
    primaryColor: savedTheme?.primaryColor || staticTheme.primaryColor,
    secondaryColor:
      savedTheme?.secondaryColor ||
      themeConfig?.colors.dark.secondary ||
      themeConfig?.colors.light.secondary ||
      staticTheme.secondaryColor,
    accentColor: savedTheme?.accentColor || staticTheme.accentColor,
    darkMode: typeof savedTheme?.darkMode === 'boolean' ? savedTheme.darkMode : staticTheme.darkMode,
    fontFamily: savedTheme?.fontFamily || staticTheme.fontFamily,
  }

  const data = createDefaultVCardData({
    slug: profile.slug || '',
    isPublic: profile.isPublic ?? true,
    isListed: profile.isListed === true,
    isDraft: profile.isDraft === true,
    theme,
    ...(themeConfig ? { themeConfig } : {}),
    personal: (() => {
      return {
        fullName: profile.name,
        email: profile.email,
        dob: toDateInputValue(profile.dob),
        gender: profile.gender?.name || '',
        relationship: profile.maritalStatus?.name || '',
        profession: (profile.prof || '').trim(),
        designation: (profile.designation || '').trim(),
        company: profile.companyName || '',
        phone: profile.phone || '',
        whatsapp: profile.whatsapp || '',
        address: profile.address || '',
        city: profile.city || '',
        state: profile.state || '',
        zipCode: profile.zipCode || '',
        website: profile.website || '',
        about: profile.about || '',
        explainerVideoUrl,
      }
    })(),
    appearance: {
      profileTemplate,
      layoutStyle: profile.profileSettings?.layoutStyle || themeConfig?.appearance.layoutStyle || 'classic',
      buttonStyle: normalizeEditorButtonStyle(
        profile.profileSettings?.buttonStyle || themeConfig?.appearance.buttonStyle
      ),
      cornerStyle: profile.profileSettings?.cornerStyle || themeConfig?.appearance.cornerStyle || 'round',
      buttonShadow: normalizeEditorButtonShadow(
        profile.profileSettings?.buttonShadow || themeConfig?.appearance.buttonShadow
      ),
      buttonType: normalizeEditorButtonType(profile.profileSettings?.buttonType || themeConfig?.appearance.buttonType),
    },
    social: {
      handles: {
        facebook: profile.facebook || '',
        instagram: profile.instagram || '',
        twitter: profile.twitter || '',
        tiktok: profile.tiktok || '',
        youtube: profile.youtube || '',
        linkedin: profile.linkedin || '',
        rumble: profile.rumble || '',
        truth: profile.truth || '',
        pinterest: profile.pinterest || '',
      },
      customLinks: (profile.socialLinks || []).map((s) => ({
        id: s.id,
        name: s.name || 'Link',
        url: s.url || '',
      })),
      games: gameIds,
    },
    education: (profile.education || []).map((e) => ({
      id: e.id,
      institute: e.institute || '',
      degree: e.degree || '',
      fromDate: toDateInputValue(e.fromDate),
      toDate: toDateInputValue(e.toDate),
      tillNow: Boolean(e.tillNow),
      corporateOwned: Boolean(e.corporateOwned),
    })),
    experience: (profile.experiences || []).map((e) => ({
      id: e.id,
      company: e.company || '',
      jobTitle: e.jobTitle || '',
      description: e.description || '',
      fromDate: toDateInputValue(e.fromDate),
      toDate: toDateInputValue(e.toDate),
      tillNow: Boolean(e.tillNow),
      corporateOwned: Boolean(e.corporateOwned),
    })),
    services: (profile.services || []).map((s) => ({
      id: s.id,
      type: 'Service',
      title: s.title || '',
      description: s.description || '',
      url: s.reviewUrl || '',
      featuredImage: s.imageUrl || '',
      mediaFrame: readOptionalMediaFrame(s.mediaFrame),
      active: s.status !== 0,
      corporateOwned: Boolean(s.corporateOwned),
    })),
    portfolio: (() => {
      const galleries = profile.galleries || []
      const portfolios = profile.portfolios || []
      const byTitle = new Map(
        portfolios.map(
          (row) =>
            [
              String(row.title || '')
                .trim()
                .toLowerCase(),
              row,
            ] as const
        )
      )
      const rows =
        galleries.length > 0
          ? galleries.map((gallery, index) => {
              const legacy =
                byTitle.get(
                  String(gallery.title || '')
                    .trim()
                    .toLowerCase()
                ) || portfolios[index]
              return {
                ...gallery,
                // Keep explicit empty featuredImage (user removed it) — do not rehydrate from legacy.
                featuredImage:
                  typeof gallery.featuredImage === 'string'
                    ? gallery.featuredImage
                    : legacy?.imageUrl || gallery.featuredImage || '',
                imageUrl:
                  typeof gallery.featuredImage === 'string'
                    ? gallery.featuredImage
                    : ('imageUrl' in gallery ? gallery.imageUrl : undefined) || legacy?.imageUrl,
              }
            })
          : portfolios
      return rows.map((p) => {
        const imageUrl = String(
          typeof p.featuredImage === 'string' ? p.featuredImage : ('imageUrl' in p && p.imageUrl) || ''
        )
        const linkUrl = String(p.url || '')
        const status = p.status
        const active = status !== 0 && status !== '0'
        const detected = imageUrl.trim()
          ? detectPortfolioType(imageUrl)
          : linkUrl.trim() && isVideoUrl(linkUrl)
            ? 'Video'
            : linkUrl.trim()
              ? detectPortfolioType(linkUrl)
              : 'Image'
        // Gallery / Photos does not use Audio as a portfolio type.
        const type = detected === 'Audio' ? 'Image' : detected
        return {
          id: p.id,
          type,
          title: p.title || '',
          description: p.description || '',
          imageUrl,
          mediaFrame: readOptionalMediaFrame(
            ('mediaFrame' in p ? p.mediaFrame : undefined) ||
              ('metas' in p && p.metas && typeof p.metas === 'object' && !Array.isArray(p.metas)
                ? (p.metas as { mediaFrame?: unknown }).mediaFrame
                : undefined)
          ),
          imageName: '',
          url: linkUrl,
          active,
          corporateOwned: Boolean('corporateOwned' in p && p.corporateOwned),
        }
      })
    })(),
    reviews: (profile.reviews || []).map((r) => {
      const rawRating = typeof r.rating === 'number' ? r.rating : Number(r.rating)
      const rating = Number.isFinite(rawRating) ? Math.min(5, Math.max(1, Math.round(rawRating))) : 5
      return {
        id: r.id,
        author: r.author || '',
        text: r.text || '',
        rating,
        imageUrl: r.imageUrl || '',
        mediaFrame: readOptionalMediaFrame(r.mediaFrame),
        url: r.reviewUrl || '',
        corporateOwned: Boolean(r.corporateOwned),
      }
    }),
    skills: skillTagsToGroups(profile.skillTags),
    displaySettings,
    extraFields,
    customTabs,
    tabLabelOverrides,
    tabSectionMeta,
    myInfo: parseMyInfoJson(settingsMap[MY_INFO_SETTING_KEY]),
    seo: parseSeoSettings(settingsMap),
    aiAssistanceEnabled: isAiAssistanceEnabled(settingsMap[AI_ASSISTANCE_SETTING_KEY], profile.slug),
    hideOwnerPhotos: isHideOwnerMediaSetting(settingsMap[HIDE_OWNER_PHOTOS_SETTING_KEY]),
    hideOwnerVideos: isHideOwnerMediaSetting(settingsMap[HIDE_OWNER_VIDEOS_SETTING_KEY]),
    hideOwnerSections: parseHideOwnerSections(settingsMap[HIDE_OWNER_SECTIONS_SETTING_KEY]),
    hiddenOwnerMedia: parseHiddenOwnerMedia(settingsMap[HIDDEN_OWNER_MEDIA_SETTING_KEY]),
    memberNavCustomized: isHideOwnerMediaSetting(settingsMap[MEMBER_NAV_CUSTOMIZED_SETTING_KEY]),
  })

  const status = resolveCardStatus({
    status: profile.status?.name,
    isDraft: profile.isDraft,
    isPublic: profile.isPublic,
  })

  const corporateMemberCard = typeof profile.corporateMemberCard === 'boolean' ? profile.corporateMemberCard : undefined

  return {
    ...(corporateMemberCard === false ? withoutCorporateMemberState(data) : data),
    id: profile.id,
    createdAt: profile.createdAt || new Date().toISOString(),
    updatedAt: profile.updatedAt || new Date().toISOString(),
    duplicatedFrom: settingsMap.duplicated_from || '',
    profileUserId: profile.userId || null,
    companyUserId: profile.companyUserId || null,
    corporateMemberCard,
    views: profile.viewCount || 0,
    saves: Number(profile.saveCount) || 0,
    clickCount: Number(profile.clickCount) || 0,
    shareCount: Number(profile.shareCount ?? profile.clickCount) || 0,
    socialClicks: profile.socialClicks || [],
    avatarImageUrl,
    backgroundImageUrl,
    status,
    isActive: status === 'active',
    isDraft: profile.isDraft === true,
  }
}

export function mapVCardDataToProfilePayload(data: VCardData) {
  const dob = (data.personal.dob || '').trim()
  const profileMediaUrl = data.displaySettings?.fields?.['Profile Image/Video']?.customValue?.trim() || ''
  const avatar =
    profileMediaUrl && !profileMediaUrl.startsWith('blob:') && /^(https?:\/\/|\/)/i.test(profileMediaUrl)
      ? profileMediaUrl
      : ''
  const themeConfig = applyEditorSettingsToThemeConfig(data.themeConfig, data.theme, data.appearance)
  return {
    name: data.personal.fullName,
    email: data.personal.email,
    slug: data.slug,
    companyName: data.personal.company,
    designation: (data.personal.designation || '').trim(),
    phone: data.personal.phone,
    whatsapp: data.personal.whatsapp,
    website: data.personal.website,
    address: data.personal.address,
    city: data.personal.city || '',
    state: data.personal.state || '',
    zipCode: data.personal.zipCode || '',
    prof: (data.personal.profession || '').trim(),
    gender: (data.personal.gender || '').trim(),
    maritalStatus: (data.personal.relationship || '').trim(),
    dob: dob || null,
    // Only explicit draft=true is a draft. `!== false` treated missing as draft and
    // re-drafted already-active cards on every autosave after Activate.
    isDraft: data.isDraft === true,
    isPublic: data.isDraft === true ? false : data.isPublic !== false,
    avatar,
    template:
      data.appearance?.profileTemplate === 'v1'
        ? 'dynamic'
        : data.appearance?.profileTemplate === 'v2'
          ? 'classic'
          : 'default',
    facebook: data.social?.handles?.facebook,
    instagram: data.social?.handles?.instagram,
    twitter: data.social?.handles?.twitter,
    tiktok: data.social?.handles?.tiktok,
    youtube: data.social?.handles?.youtube,
    linkedin: data.social?.handles?.linkedin,
    rumble: data.social?.handles?.rumble,
    truth: data.social?.handles?.truth,
    pinterest: data.social?.handles?.pinterest,
    settings: mapVCardEditorSettingsPayload(data),
    profileSettings: {
      ...(data.appearance
        ? {
            profileTemplate: data.appearance.profileTemplate,
            layoutStyle: data.appearance.layoutStyle,
            buttonStyle: data.appearance.buttonStyle,
            cornerStyle: data.appearance.cornerStyle,
            buttonShadow: data.appearance.buttonShadow ?? 'none',
            buttonType: data.appearance.buttonType ?? 'default',
          }
        : {}),
      ...(themeConfig ? { themeConfig } : {}),
    },
  }
}

function normalizeEditorButtonStyle(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return 'solid'
  const v = value.trim().toLowerCase()
  if (v === 'filled') return 'solid'
  if (v === 'outlined') return 'outline'
  if (v === 'solid' || v === 'soft' || v === 'outline' || v === 'glass') return v
  return 'solid'
}

function normalizeEditorButtonShadow(value: unknown): 'none' | 'soft' | 'strong' | 'hard' {
  if (value === 'soft' || value === 'strong' || value === 'hard' || value === 'none') return value
  return 'none'
}

function normalizeEditorButtonType(value: unknown): 'default' | 'primary' | 'secondary' {
  if (value === 'primary' || value === 'secondary' || value === 'default') return value
  return 'default'
}

function isLocalTempId(id: string): boolean {
  // Keep in sync with isEditorDraftId in vcardAutosave.ts (AI paste uses blog_/port_ too).
  return /^(pf_|sk_|post_|blog_|faq_|svc_|sec_|rev_|port_|edu_|exp_|cert_|custom_item_)/.test(id)
}

type VisibilityPatchTarget = {
  isPublic?: boolean
  isDraft?: boolean
  status?: { id?: string; name?: string | null } | null
}

/** Body that only flips public/draft/status — safe to patch list cache without full LIST refetch. */
function isVisibilityStatusOnlyBody(body: Record<string, unknown>): boolean {
  const keys = Object.keys(body)
  return keys.length > 0 && keys.every((k) => k === 'isPublic' || k === 'isDraft' || k === 'status')
}

function visibilityStatusName(body: Record<string, unknown>, profile: VisibilityPatchTarget): string | undefined {
  if (typeof body.status === 'string' && body.status.trim()) return body.status.trim().toLowerCase()
  if (profile.isDraft) return 'draft'
  if (profile.isPublic === false) return 'inactive'
  if (profile.isPublic === true) return 'active'
  return undefined
}

function applyVisibilityStatusPatch(profile: VisibilityPatchTarget, body: Record<string, unknown>) {
  const patchIsPublic = typeof body.isPublic === 'boolean'
  const patchIsDraft = typeof body.isDraft === 'boolean'
  if (patchIsDraft) {
    profile.isDraft = body.isDraft as boolean
    if (body.isDraft === true) {
      profile.isPublic = false
    } else if (!patchIsPublic) {
      profile.isPublic = true
    } else {
      profile.isPublic = body.isPublic as boolean
    }
  } else if (patchIsPublic) {
    profile.isPublic = body.isPublic as boolean
  }
  const nextName = visibilityStatusName(body, profile)
  if (nextName) {
    profile.status = { id: profile.status?.id || '', name: nextName }
  }
}

/** Injected endpoints are not on base `api` typings; cast util for cache patches. */
function patchGetProfilesCache(
  dispatch: (action: unknown) => { undo: () => void },
  args: ProfilesListQuery | void,
  recipe: (draft: ProfilesListResult) => void
) {
  return dispatch(
    (
      api.util.updateQueryData as unknown as (
        endpointName: 'getProfiles',
        endpointArgs: ProfilesListQuery | void,
        updateRecipe: (draft: ProfilesListResult) => void
      ) => unknown
    )('getProfiles', args, recipe)
  )
}

function patchGetProfileCache(
  dispatch: (action: unknown) => { undo: () => void },
  id: string,
  recipe: (draft: ApiProfile) => void
) {
  return dispatch(
    (
      api.util.updateQueryData as unknown as (
        endpointName: 'getProfile',
        endpointArgs: string,
        updateRecipe: (draft: ApiProfile) => void
      ) => unknown
    )('getProfile', id, recipe)
  )
}

type AdminProfilesCacheDraft = {
  items: Array<VisibilityPatchTarget & { id: string } & Partial<AdminProfileRow>>
  total?: number
}

function patchGetAdminProfilesCache(
  dispatch: (action: unknown) => { undo: () => void },
  args: unknown,
  recipe: (draft: AdminProfilesCacheDraft) => void
) {
  return dispatch(
    (
      api.util.updateQueryData as unknown as (
        endpointName: 'getAdminProfiles',
        endpointArgs: unknown,
        updateRecipe: (draft: AdminProfilesCacheDraft) => void
      ) => unknown
    )('getAdminProfiles', args, recipe)
  )
}

function cloneAdminProfileRow(
  row: VisibilityPatchTarget & { id: string } & Partial<AdminProfileRow>
): VisibilityPatchTarget & { id: string } & Partial<AdminProfileRow> {
  return {
    ...row,
    status: row.status ? { id: row.status.id || '', name: row.status.name || '' } : row.status,
  }
}

const profilesApi = api.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getProfiles: builder.query<ProfilesListResult, ProfilesListQuery | void>({
      query: (params) => {
        const search = new URLSearchParams()
        if (params?.scope) search.set('scope', params.scope)
        if (params?.q) search.set('q', params.q)
        if (params?.status && params.status !== 'all') search.set('status', params.status)
        if (params?.sortBy) search.set('sortBy', params.sortBy)
        if (params?.sortDir) search.set('sortDir', params.sortDir)
        if (params?.skip != null) search.set('skip', String(params.skip))
        search.set('limit', String(params?.limit ?? 24))
        const qs = search.toString()
        return `/profiles?${qs}`
      },
      transformResponse: (res: Envelope<ProfilesListResult | ApiProfile[]>) => {
        const payload = res.data
        if (Array.isArray(payload)) {
          return {
            items: payload,
            total: res.totalDoc ?? payload.length,
            capacity: {
              limit: null,
              used: payload.length,
              remaining: null,
              canCreate: true,
            },
          }
        }
        return {
          items: payload?.items || [],
          total: payload?.total ?? res.totalDoc ?? 0,
          capacity: payload?.capacity || {
            limit: null,
            used: payload?.items?.length || 0,
            remaining: null,
            canCreate: true,
          },
        }
      },
      providesTags: (result) =>
        result
          ? [
              ...result.items.map((p) => ({ type: 'profiles' as const, id: p.id })),
              { type: 'profiles' as const, id: 'LIST' },
            ]
          : [{ type: 'profiles', id: 'LIST' }],
      keepUnusedDataFor: 60,
    }),
    getProfile: builder.query<ApiProfile, string>({
      query: (id) => `/profiles/${id}`,
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      providesTags: (_r, _e, id) => [{ type: 'profiles', id }],
    }),
    getSmsQuota: builder.query<SmsQuotaAlert[], string>({
      query: (ids) => `/profiles/sms-quota?ids=${encodeURIComponent(ids)}`,
      transformResponse: (res: Envelope<SmsQuotaAlert[]>) => res.data,
    }),
    checkSlug: builder.query<
      { slug: string; available: boolean; suggestion: string },
      { slug: string; excludeId?: string }
    >({
      query: ({ slug, excludeId }) => {
        const params = new URLSearchParams({ slug })
        if (excludeId) params.set('excludeId', excludeId)
        return `/profiles/check-slug?${params.toString()}`
      },
      transformResponse: (res: Envelope<{ slug: string; available: boolean; suggestion: string }>) => res.data,
    }),
    createProfile: builder.mutation<
      ApiProfile,
      Partial<ReturnType<typeof mapVCardDataToProfilePayload>> & { ownerUserId?: string; creationKey?: string }
    >({
      query: (body) => ({ url: '/profiles', method: 'POST', body }),
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      invalidatesTags: [
        { type: 'profiles', id: 'LIST' },
        { type: 'adminProfiles', id: 'LIST' },
        { type: 'adminProfiles', id: 'FILTERS' },
        'dashboard',
      ],
    }),
    duplicateProfile: builder.mutation<
      ApiProfile,
      | string
      | {
          id: string
          body?: {
            name: string
            email: string
            password?: string
            phone?: string
            designation?: string
          }
        }
    >({
      query: (arg) => {
        const id = typeof arg === 'string' ? arg : arg.id
        const body = typeof arg === 'string' ? undefined : arg.body
        return { url: `/profiles/${id}/duplicate`, method: 'POST', ...(body ? { body } : {}) }
      },
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      invalidatesTags: [
        { type: 'profiles', id: 'LIST' },
        { type: 'adminProfiles', id: 'LIST' },
        { type: 'adminProfiles', id: 'FILTERS' },
        'dashboard',
      ],
    }),
    updateProfileCard: builder.mutation<ApiProfile, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({ url: `/profiles/${id}`, method: 'PATCH', body }),
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      async onQueryStarted({ id, body }, { dispatch, queryFulfilled, getState }) {
        const runDispatch = dispatch as unknown as (action: unknown) => { undo: () => void }
        if (!isVisibilityStatusOnlyBody(body)) {
          try {
            const { data } = await queryFulfilled
            if (!data) return
            patchGetProfileCache(runDispatch, id, (draft) => {
              Object.assign(draft, data)
            })
          } catch {
            /* keep existing cache on failed save */
          }
          return
        }

        const patchResults: Array<{ undo: () => void }> = []
        const applyServerVisibility = (item: VisibilityPatchTarget, data: ApiProfile) => {
          item.isPublic = data.isPublic
          item.isDraft = data.isDraft
          if (data.status) item.status = data.status
        }

        const listEntries = api.util.selectInvalidatedBy(getState(), [{ type: 'profiles', id: 'LIST' }])
        for (const entry of listEntries) {
          if (entry.endpointName !== 'getProfiles') continue
          patchResults.push(
            patchGetProfilesCache(runDispatch, entry.originalArgs as ProfilesListQuery | void, (draft) => {
              const item = draft.items.find((p) => p.id === id)
              if (item) applyVisibilityStatusPatch(item, body)
            })
          )
        }

        const adminListState = (
          getState() as {
            adminVCardsList?: {
              accumulatedItems: Array<{
                id: string
                isPublic?: boolean
                isDraft?: boolean
                status?: { id?: string; name?: string } | null
              }>
            }
            vcards?: { byId?: Record<string, VCardRecord> }
          }
        ).adminVCardsList
        const vcardsState = (getState() as { vcards?: { byId?: Record<string, VCardRecord> } }).vcards
        const prevAdminRow = adminListState?.accumulatedItems.find((row) => row.id === id)
        const prevVCard = vcardsState?.byId?.[id]
        const wasDraft =
          prevAdminRow?.isDraft === true ||
          prevVCard?.isDraft === true ||
          String(prevAdminRow?.status?.name || prevVCard?.status || '').toLowerCase() === 'draft'
        const nextIsDraft = nextDraftFlag(body, wasDraft)
        const nextIsPublic =
          typeof body.isPublic === 'boolean' ? body.isPublic : Boolean(prevAdminRow?.isPublic ?? prevVCard?.isPublic)
        const nextStatusName =
          typeof body.status === 'string'
            ? body.status.trim().toLowerCase()
            : nextIsDraft
              ? 'draft'
              : nextIsPublic
                ? 'active'
                : 'inactive'
        const movedAdminRow = prevAdminRow
          ? cloneAdminProfileRow(prevAdminRow as VisibilityPatchTarget & { id: string } & Partial<AdminProfileRow>)
          : null
        if (movedAdminRow) applyVisibilityStatusPatch(movedAdminRow, body)

        const adminListEntries = api.util.selectInvalidatedBy(getState(), [{ type: 'adminProfiles', id: 'LIST' }])
        for (const entry of adminListEntries) {
          if (entry.endpointName !== 'getAdminProfiles') continue
          patchResults.push(
            patchGetAdminProfilesCache(runDispatch, entry.originalArgs, (draft) => {
              const lifecycle = queryLifecycle(entry.originalArgs)
              const item = draft.items.find((row) => row.id === id)
              if (item) applyVisibilityStatusPatch(item, body)
              if (typeof draft.total === 'number') {
                draft.total = adjustLifecycleTotal(draft.total, lifecycle, wasDraft, nextIsDraft)
              }
              if (shouldRemoveFromLifecycleList(lifecycle, wasDraft, nextIsDraft)) {
                draft.items = draft.items.filter((row) => row.id !== id)
              } else if (
                shouldInsertIntoLifecycleList(lifecycle, wasDraft, nextIsDraft) &&
                movedAdminRow &&
                !draft.items.some((row) => row.id === id)
              ) {
                draft.items = [movedAdminRow, ...draft.items]
              }
            })
          )
        }

        patchResults.push(
          patchGetProfileCache(runDispatch, id, (draft) => {
            applyVisibilityStatusPatch(draft, body)
          })
        )

        dispatch(
          patchAdminVCardsListItem({
            id,
            ...(typeof body.isPublic === 'boolean' ? { isPublic: body.isPublic } : {}),
            ...(typeof body.isDraft === 'boolean' ? { isDraft: body.isDraft } : {}),
            statusName: nextStatusName,
          })
        )
        dispatch(
          updateVCard({
            id,
            patch: {
              isPublic: nextIsPublic,
              isDraft: nextIsDraft,
              isActive: !nextIsDraft && nextIsPublic,
              status: nextStatusName,
            },
          })
        )

        try {
          const { data } = await queryFulfilled
          if (!data) return

          for (const entry of api.util.selectInvalidatedBy(getState(), [{ type: 'profiles', id: 'LIST' }])) {
            if (entry.endpointName !== 'getProfiles') continue
            patchGetProfilesCache(runDispatch, entry.originalArgs as ProfilesListQuery | void, (draft) => {
              const item = draft.items.find((p) => p.id === id)
              if (item) applyServerVisibility(item, data)
            })
          }
          for (const entry of api.util.selectInvalidatedBy(getState(), [{ type: 'adminProfiles', id: 'LIST' }])) {
            if (entry.endpointName !== 'getAdminProfiles') continue
            patchGetAdminProfilesCache(runDispatch, entry.originalArgs, (draft) => {
              const item = draft.items.find((p) => p.id === id)
              if (item) applyServerVisibility(item, data)
            })
          }
          patchGetProfileCache(runDispatch, id, (draft) => {
            applyServerVisibility(draft, data)
          })
          dispatch(
            patchAdminVCardsListItem({
              id,
              isPublic: data.isPublic,
              isDraft: data.isDraft,
              statusName: data.status?.name || nextStatusName,
            })
          )
          dispatch(
            updateVCard({
              id,
              patch: {
                isPublic: data.isPublic,
                isDraft: Boolean(data.isDraft),
                isActive: !data.isDraft && Boolean(data.isPublic),
                status: data.status?.name || nextStatusName,
              },
            })
          )
        } catch {
          patchResults.forEach((p) => p.undo())
          if (prevAdminRow) {
            dispatch(
              patchAdminVCardsListItem({
                id,
                isPublic: prevAdminRow.isPublic,
                isDraft: prevAdminRow.isDraft,
                statusName: prevAdminRow.status?.name,
              })
            )
          }
          if (prevVCard) {
            dispatch(
              updateVCard({
                id,
                patch: {
                  isPublic: prevVCard.isPublic,
                  isDraft: prevVCard.isDraft,
                  isActive: prevVCard.isActive,
                  status: prevVCard.status,
                },
              })
            )
          }
        }
      },
      invalidatesTags: () => [],
    }),
    deleteProfile: builder.mutation<{ id: string }, string>({
      query: (id) => ({ url: `/profiles/${id}`, method: 'DELETE' }),
      invalidatesTags: [
        { type: 'profiles', id: 'LIST' },
        { type: 'adminProfiles', id: 'LIST' },
        { type: 'adminProfiles', id: 'FILTERS' },
        'dashboard',
      ],
    }),
    replaceEducation: builder.mutation<ApiProfile, { id: string; items: unknown[] }>({
      query: ({ id, items }) => ({ url: `/profiles/${id}/education`, method: 'PUT', body: { items } }),
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      invalidatesTags: () => [],
    }),
    replaceExperiences: builder.mutation<ApiProfile, { id: string; items: unknown[] }>({
      query: ({ id, items }) => ({ url: `/profiles/${id}/experiences`, method: 'PUT', body: { items } }),
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      invalidatesTags: () => [],
    }),
    replaceServices: builder.mutation<ApiProfile, { id: string; items: unknown[] }>({
      query: ({ id, items }) => ({ url: `/profiles/${id}/services`, method: 'PUT', body: { items } }),
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      invalidatesTags: () => [],
    }),
    replacePortfolios: builder.mutation<ApiProfile, { id: string; items: unknown[] }>({
      query: ({ id, items }) => ({ url: `/profiles/${id}/portfolios`, method: 'PUT', body: { items } }),
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      invalidatesTags: () => [],
    }),
    replaceReviews: builder.mutation<ApiProfile, { id: string; items: unknown[] }>({
      query: ({ id, items }) => ({ url: `/profiles/${id}/reviews`, method: 'PUT', body: { items } }),
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      invalidatesTags: () => [],
    }),
    replaceSkills: builder.mutation<ApiProfile, { id: string; items: unknown[] }>({
      query: ({ id, items }) => ({ url: `/profiles/${id}/skills`, method: 'PUT', body: { items } }),
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      invalidatesTags: () => [],
    }),
    replaceSocialLinks: builder.mutation<ApiProfile, { id: string; items: unknown[] }>({
      query: ({ id, items }) => ({ url: `/profiles/${id}/social-links`, method: 'PUT', body: { items } }),
      transformResponse: (res: Envelope<ApiProfile>) => res.data,
      invalidatesTags: () => [],
    }),
    listCardChangeHistory: builder.query<
      {
        items: CardChangeHistoryItem[]
        total: number
        inventory?: { tabCount: number; tabs: CardTabCount[]; personalMedia?: CardMediaSlot[] }
        backups?: CardDailyBackupSummary[]
      },
      { id: string }
    >({
      query: ({ id }) => `/profiles/${id}/change-history?limit=100`,
      transformResponse: (
        res: Envelope<{
          items: CardChangeHistoryItem[]
          total: number
          inventory?: { tabCount: number; tabs: CardTabCount[]; personalMedia?: CardMediaSlot[] }
          backups?: CardDailyBackupSummary[]
        }>
      ) => res.data || { items: [], total: 0 },
      providesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:history` }],
    }),
    restoreCardChange: builder.mutation<CardChangeRestoreResult, { id: string; historyId: string }>({
      query: ({ id, historyId }) => ({
        url: `/profiles/${id}/change-history/${historyId}/restore`,
        method: 'POST',
      }),
      transformResponse: (res: Envelope<CardChangeRestoreResult>) => res.data,
      invalidatesTags: (_r, _e, arg) => [
        { type: 'profiles', id: arg.id },
        { type: 'profiles', id: `${arg.id}:history` },
      ],
    }),
    getCardMediaStatus: builder.query<CardMediaItem[], { id: string }>({
      query: ({ id }) => `/media/status?profileId=${encodeURIComponent(id)}`,
      transformResponse: (res: Envelope<{ items: CardMediaItem[] }>) => res.data?.items || [],
      providesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:media` }],
    }),
    repairCardMedia: builder.mutation<CardMediaRepairResult & { message?: string }, { id: string }>({
      query: ({ id }) => ({ url: `/media/repair`, method: 'POST', body: { profileId: id } }),
      transformResponse: (res: Envelope<CardMediaRepairResult>) => ({ ...res.data, message: res.message }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'profiles', id: arg.id },
        { type: 'profiles', id: `${arg.id}:media` },
      ],
    }),
    listProfilePosts: builder.query<ApiPost[], { id: string; postType?: string }>({
      query: ({ id, postType }) =>
        postType ? `/profiles/${id}/posts?postType=${encodeURIComponent(postType)}` : `/profiles/${id}/posts`,
      transformResponse: (res: Envelope<ApiPost[]>) => res.data || [],
      providesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:posts` }],
    }),
    createProfilePost: builder.mutation<
      ApiPost,
      {
        id: string
        body: {
          title?: string
          description?: string
          postTypeName?: string
          url?: string
          featuredImage?: string
          status?: string
          metas?: Record<string, string>
          documents?: PostDocumentPayload[]
        }
      }
    >({
      query: ({ id, body }) => ({ url: `/profiles/${id}/posts`, method: 'POST', body }),
      transformResponse: (res: Envelope<ApiPost>) => res.data,
      invalidatesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:posts` }],
    }),
    updateProfilePost: builder.mutation<
      ApiPost,
      {
        id: string
        postId: string
        body: {
          title?: string
          description?: string
          url?: string
          featuredImage?: string
          status?: string
          sortOrder?: number
          metas?: Record<string, string>
          documents?: PostDocumentPayload[]
        }
      }
    >({
      query: ({ id, postId, body }) => ({ url: `/profiles/${id}/posts/${postId}`, method: 'PATCH', body }),
      transformResponse: (res: Envelope<ApiPost>) => res.data,
      invalidatesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:posts` }],
    }),
    deleteProfilePost: builder.mutation<{ id: string; deleted: boolean }, { id: string; postId: string }>({
      query: ({ id, postId }) => ({ url: `/profiles/${id}/posts/${postId}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:posts` }],
    }),
    listProfileBlogs: builder.query<ApiPost[], string | { id: string; limit?: number }>({
      query: (arg) => {
        const id = typeof arg === 'string' ? arg : arg.id
        const limit = typeof arg === 'string' ? undefined : arg.limit
        return limit ? `/profiles/${id}/blogs?limit=${limit}` : `/profiles/${id}/blogs`
      },
      transformResponse: (res: Envelope<ApiPost[] | { items?: ApiPost[] }>) => {
        const payload = res.data
        const rows = Array.isArray(payload) ? payload : payload?.items || []
        return rows.map(normalizeDirectItemToApiPost)
      },
      providesTags: (_r, _e, arg) => {
        const id = typeof arg === 'string' ? arg : arg.id
        return [{ type: 'profiles', id: `${id}:blogs` }]
      },
    }),
    createProfileBlog: builder.mutation<
      ApiPost,
      {
        id: string
        body: {
          title?: string
          description?: string
          url?: string
          featuredImage?: string
          status?: string
          sortOrder?: number
          metas?: Record<string, string>
          category?: string
          date?: string
        }
      }
    >({
      query: ({ id, body }) => ({
        url: `/profiles/${id}/blogs`,
        method: 'POST',
        body: {
          ...body,
          category: body.category ?? body.metas?.category,
          date: body.date ?? body.metas?.date,
        },
      }),
      transformResponse: (res: Envelope<ApiPost>) => normalizeDirectItemToApiPost(res.data),
      invalidatesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:blogs` }],
    }),
    updateProfileBlog: builder.mutation<
      ApiPost,
      {
        id: string
        blogId: string
        body: {
          title?: string
          description?: string
          url?: string
          featuredImage?: string
          status?: string
          sortOrder?: number
          metas?: Record<string, string>
          category?: string
          date?: string
        }
      }
    >({
      query: ({ id, blogId, body }) => ({
        url: `/profiles/${id}/blogs/${blogId}`,
        method: 'PATCH',
        body: {
          ...body,
          category: body.category ?? body.metas?.category,
          date: body.date ?? body.metas?.date,
        },
      }),
      transformResponse: (res: Envelope<ApiPost>) => normalizeDirectItemToApiPost(res.data),
      invalidatesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:blogs` }],
    }),
    deleteProfileBlog: builder.mutation<{ deleted: boolean }, { id: string; blogId: string }>({
      query: ({ id, blogId }) => ({ url: `/profiles/${id}/blogs/${blogId}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:blogs` }],
    }),
    listEditorSections: builder.query<{ blogs: ApiPost[]; tabs: Record<string, ApiPost[]> }, string>({
      query: (id) => `/profiles/${id}/editor-sections`,
      transformResponse: (res: Envelope<{ blogs?: ApiPost[]; tabs?: Record<string, ApiPost[]> }>) => {
        const payload = res.data || {}
        const tabs: Record<string, ApiPost[]> = {}
        for (const [key, rows] of Object.entries(payload.tabs || {})) {
          tabs[key] = (Array.isArray(rows) ? rows : []).map(normalizeDirectItemToApiPost)
        }
        return {
          blogs: (payload.blogs || []).map(normalizeDirectItemToApiPost),
          tabs,
        }
      },
      providesTags: (_r, _e, id) => [{ type: 'profiles', id: `${id}:editor-sections` }],
    }),
    listProfileTabItems: builder.query<ApiPost[], { id: string; tabKey: string; limit?: number }>({
      query: ({ id, tabKey, limit }) =>
        `/profiles/${id}/tabs/${encodeURIComponent(tabKey)}${limit ? `?limit=${limit}` : ''}`,
      transformResponse: (res: Envelope<ApiPost[] | { items?: ApiPost[] }>) => {
        const payload = res.data
        const rows = Array.isArray(payload) ? payload : payload?.items || []
        return rows.map(normalizeDirectItemToApiPost)
      },
      providesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:tab:${arg.tabKey}` }],
    }),
    createProfileTabItem: builder.mutation<
      ApiPost,
      {
        id: string
        tabKey: string
        body: {
          title?: string
          description?: string
          url?: string
          featuredImage?: string
          status?: string
          sortOrder?: number
          metas?: Record<string, string>
        }
      }
    >({
      query: ({ id, tabKey, body }) => ({
        url: `/profiles/${id}/tabs/${encodeURIComponent(tabKey)}`,
        method: 'POST',
        body,
      }),
      transformResponse: (res: Envelope<ApiPost>) => normalizeDirectItemToApiPost(res.data),
      invalidatesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:tab:${arg.tabKey}` }],
    }),
    updateProfileTabItem: builder.mutation<
      ApiPost,
      {
        id: string
        tabKey: string
        itemId: string
        body: {
          title?: string
          description?: string
          url?: string
          featuredImage?: string
          status?: string
          sortOrder?: number
          metas?: Record<string, string>
        }
      }
    >({
      query: ({ id, tabKey, itemId, body }) => ({
        url: `/profiles/${id}/tabs/${encodeURIComponent(tabKey)}/${itemId}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (res: Envelope<ApiPost>) => normalizeDirectItemToApiPost(res.data),
      invalidatesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:tab:${arg.tabKey}` }],
    }),
    deleteProfileTabItem: builder.mutation<{ deleted: boolean }, { id: string; tabKey: string; itemId: string }>({
      query: ({ id, tabKey, itemId }) => ({
        url: `/profiles/${id}/tabs/${encodeURIComponent(tabKey)}/${itemId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'profiles', id: `${arg.id}:tab:${arg.tabKey}` }],
    }),
    getDashboardStats: builder.query<DashboardStats, DashboardStatsQuery | void>({
      query: (params) => {
        const search = new URLSearchParams()
        search.set('period', params?.period ?? 'all')
        if (params?.scope) search.set('scope', params.scope)
        return `/profiles/dashboard/stats?${search.toString()}`
      },
      transformResponse: (res: Envelope<DashboardStats>) => res.data,
      providesTags: ['dashboard'],
      keepUnusedDataFor: 90,
    }),
    getDashboardSummary: builder.query<DashboardSummary, DashboardStatsQuery | void>({
      query: (params) => {
        const search = new URLSearchParams()
        search.set('period', params?.period ?? 'all')
        if (params?.scope) search.set('scope', params.scope)
        return `/profiles/dashboard/summary?${search.toString()}`
      },
      transformResponse: (res: Envelope<DashboardSummary>) => res.data,
      providesTags: ['dashboard'],
      keepUnusedDataFor: 90,
    }),
    getRecentEngagement: builder.query<DashboardEngagementPage, DashboardEngagementQuery | void>({
      query: (params) => {
        const search = new URLSearchParams()
        const skip = params?.skip ?? 0
        const limit = params?.limit ?? 10
        search.set('skip', String(skip))
        search.set('limit', String(limit))
        if (params?.profileId) search.set('profileId', params.profileId)
        if (params?.eventType) search.set('eventType', params.eventType)
        return `/profiles/dashboard/engagement?${search.toString()}`
      },
      transformResponse: (res: Envelope<DashboardEngagementPage>) => res.data,
      providesTags: ['dashboard'],
    }),
    getWeeklyEngagement: builder.query<WeeklyEngagement, WeeklyEngagementQuery | void>({
      query: (params) => {
        const search = new URLSearchParams()
        if (params?.scope) search.set('scope', params.scope)
        if (params?.profileId) search.set('profileId', params.profileId)
        const qs = search.toString()
        return qs ? `/profiles/dashboard/weekly-engagement?${qs}` : '/profiles/dashboard/weekly-engagement'
      },
      transformResponse: (res: Envelope<WeeklyEngagement>) => res.data,
      providesTags: ['dashboard'],
      keepUnusedDataFor: 60,
    }),
    getConsolidatedEngagement: builder.query<ConsolidatedEngagement, ConsolidatedEngagementQuery | void>({
      query: (params) => {
        const search = new URLSearchParams()
        if (params?.scope) search.set('scope', params.scope)
        const qs = search.toString()
        return qs ? `/profiles/dashboard/consolidated-engagement?${qs}` : '/profiles/dashboard/consolidated-engagement'
      },
      transformResponse: (res: Envelope<ConsolidatedEngagement>) => res.data || { months: [], series: [] },
      providesTags: ['dashboard'],
    }),
    getSocialClicks: builder.query<LiveSocialClickRow[], SocialClicksQuery | void>({
      query: (params) => {
        const search = new URLSearchParams()
        if (params?.scope) search.set('scope', params.scope)
        if (params?.profileId) search.set('profileId', params.profileId)
        const qs = search.toString()
        return qs ? `/profiles/dashboard/social-clicks?${qs}` : '/profiles/dashboard/social-clicks'
      },
      transformResponse: (res: Envelope<LiveSocialClickRow[]>) => res.data || [],
      providesTags: ['dashboard'],
      keepUnusedDataFor: 60,
    }),
    getSocialClicksByCard: builder.query<SocialClicksByCardRow[], SocialClicksQuery | void>({
      query: (params) => {
        const search = new URLSearchParams()
        if (params?.scope) search.set('scope', params.scope)
        const qs = search.toString()
        return qs ? `/profiles/dashboard/social-clicks-by-card?${qs}` : '/profiles/dashboard/social-clicks-by-card'
      },
      transformResponse: (res: Envelope<SocialClicksByCardRow[]>) => res.data || [],
      providesTags: ['dashboard'],
      keepUnusedDataFor: 60,
    }),
    exportDashboardOverview: builder.mutation<Blob, DashboardStatsQuery | void>({
      query: (params) => {
        const period = params?.period ?? 'all'
        return {
          url: `/profiles/dashboard/export?period=${encodeURIComponent(period)}`,
          method: 'GET',
          responseHandler: async (response: Response) => response.blob(),
        }
      },
    }),
    getPackages: builder.query<OwnerPackage[], void>({
      query: () => '/profiles/packages',
      transformResponse: (res: Envelope<OwnerPackage[]>) => res.data || [],
    }),
    getSubscriptions: builder.query<OwnerSubscription[], void>({
      query: () => '/profiles/subscriptions',
      transformResponse: (res: Envelope<OwnerSubscription[]>) => res.data || [],
    }),
    createBillingCheckout: builder.mutation<
      { url: string | null; assigned: boolean; firstInvoiceCents?: number; recurringCents?: number },
      { packageId: string }
    >({
      query: (body) => ({ url: '/billing/checkout', method: 'POST', body }),
      transformResponse: (
        res: Envelope<{ url: string | null; assigned: boolean; firstInvoiceCents?: number; recurringCents?: number }>
      ) => res.data,
      invalidatesTags: ['auth'],
    }),
    createAiAssistanceCheckout: builder.mutation<
      { url: string | null; assigned: boolean; firstInvoiceCents?: number; recurringCents?: number },
      { profileId?: string; successPath?: string; cancelPath?: string }
    >({
      query: (body) => ({ url: '/billing/checkout-ai-assistance', method: 'POST', body }),
      transformResponse: (
        res: Envelope<{ url: string | null; assigned: boolean; firstInvoiceCents?: number; recurringCents?: number }>
      ) => res.data,
      invalidatesTags: ['auth'],
    }),
    getEntitlements: builder.query<EffectiveEntitlements, void>({
      query: () => '/profiles/entitlements',
      transformResponse: (res: Envelope<EffectiveEntitlements>) => res.data,
      providesTags: ['auth'],
    }),
    getContacts: builder.query<ContactsPage, ContactsListQuery | string | void>({
      query: (params) => {
        const search = new URLSearchParams()
        if (typeof params === 'string' && params) {
          search.set('profileId', params)
        } else if (params && typeof params === 'object') {
          if (params.profileId) search.set('profileId', params.profileId)
          if (params.skip != null) search.set('skip', String(params.skip))
          if (params.limit != null) search.set('limit', String(params.limit))
          if (params.source) search.set('source', params.source)
        }
        const qs = search.toString()
        return qs ? `/profiles/contacts?${qs}` : '/profiles/contacts'
      },
      transformResponse: (res: Envelope<ProfileContact[]>, _meta, arg) => {
        const items = res.data || []
        const skip = typeof arg === 'object' && arg ? (arg.skip ?? 0) : 0
        const limit = typeof arg === 'object' && arg ? (arg.limit ?? 50) : 50
        const total = res.totalDoc ?? items.length
        return {
          items,
          total,
          skip,
          limit,
          hasMore: skip + items.length < total,
        }
      },
      providesTags: ['dashboard'],
      keepUnusedDataFor: 60,
    }),
    patchContact: builder.mutation<
      ProfileContact,
      { id: string; privateNotes?: string; lastReply?: string; source?: ProfileContact['source'] }
    >({
      query: ({ id, ...body }) => ({
        url: `/profiles/contacts/${encodeURIComponent(id)}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (res: Envelope<ProfileContact>) => res.data,
      invalidatesTags: ['dashboard'],
    }),
    deleteContact: builder.mutation<{ id: string; deleted: boolean }, string>({
      query: (id) => ({
        url: `/profiles/contacts/${encodeURIComponent(id)}`,
        method: 'DELETE',
      }),
      transformResponse: (res: Envelope<{ id: string; deleted: boolean }>) => res.data,
      invalidatesTags: ['dashboard'],
    }),
    exportContactsCsv: builder.mutation<Blob, string | void>({
      query: (profileId) => ({
        url: profileId
          ? `/profiles/contacts/export?profileId=${encodeURIComponent(profileId)}`
          : '/profiles/contacts/export',
        method: 'GET',
        responseHandler: async (response: Response) => response.blob(),
      }),
    }),
    getTeamNotices: builder.query<TeamNotice[], void>({
      query: () => '/profiles/team-notices',
      transformResponse: (res: Envelope<TeamNotice[]>) => res.data || [],
      providesTags: ['dashboard'],
    }),
    createTeamNotice: builder.mutation<
      TeamNotice,
      {
        text: string
        type: 'broadcast' | 'system' | 'info' | 'warning' | 'success'
        audience: 'all' | 'savers'
        targetProfileId?: string
        deliver?: boolean
        onlyBackoffice?: boolean
        mediaUrl?: string
        mediaKind?: 'audio' | 'video' | 'gif'
      }
    >({
      query: (body) => ({ url: '/profiles/team-notices', method: 'POST', body }),
      transformResponse: (res: Envelope<TeamNotice>) => res.data,
      invalidatesTags: ['dashboard'],
    }),
    deleteTeamNotice: builder.mutation<{ id: string; deleted: boolean }, string>({
      query: (id) => ({ url: `/profiles/team-notices/${encodeURIComponent(id)}`, method: 'DELETE' }),
      transformResponse: (res: Envelope<{ id: string; deleted: boolean }>) => res.data,
      invalidatesTags: ['dashboard'],
    }),
    uploadMedia: builder.mutation<
      { url: string; publicId: string; attachment?: unknown },
      { file: File; profileId?: string; attachmentType?: string }
    >({
      query: ({ file, profileId, attachmentType }) => {
        const form = new FormData()
        form.append('file', file)
        if (profileId) form.append('profileId', profileId)
        if (attachmentType) form.append('attachmentType', attachmentType)
        if (profileId) {
          form.append('attachableType', 'Profile')
          form.append('attachableId', profileId)
        }
        return { url: '/media/upload', method: 'POST', body: form }
      },
      transformResponse: (res: Envelope<{ url: string; publicId: string; attachment?: unknown }>) => res.data,
    }),
  }),
})

export { isLocalTempId }

export const {
  useGetProfilesQuery,
  useGetProfileQuery,
  useGetSmsQuotaQuery,
  useCheckSlugQuery,
  useCreateProfileMutation,
  useDuplicateProfileMutation,
  useUpdateProfileCardMutation,
  useDeleteProfileMutation,
  useReplaceEducationMutation,
  useReplaceExperiencesMutation,
  useReplaceServicesMutation,
  useReplacePortfoliosMutation,
  useReplaceReviewsMutation,
  useReplaceSkillsMutation,
  useReplaceSocialLinksMutation,
  useListCardChangeHistoryQuery,
  useRestoreCardChangeMutation,
  useRepairCardMediaMutation,
  useGetCardMediaStatusQuery,
  useListProfilePostsQuery,
  useLazyListProfilePostsQuery,
  useCreateProfilePostMutation,
  useUpdateProfilePostMutation,
  useDeleteProfilePostMutation,
  useListProfileBlogsQuery,
  useLazyListProfileBlogsQuery,
  useListEditorSectionsQuery,
  useLazyListEditorSectionsQuery,
  useCreateProfileBlogMutation,
  useUpdateProfileBlogMutation,
  useDeleteProfileBlogMutation,
  useListProfileTabItemsQuery,
  useLazyListProfileTabItemsQuery,
  useCreateProfileTabItemMutation,
  useUpdateProfileTabItemMutation,
  useDeleteProfileTabItemMutation,
  useGetDashboardStatsQuery,
  useGetDashboardSummaryQuery,
  useGetRecentEngagementQuery,
  useGetWeeklyEngagementQuery,
  useGetConsolidatedEngagementQuery,
  useGetSocialClicksQuery,
  useGetSocialClicksByCardQuery,
  useExportDashboardOverviewMutation,
  useGetPackagesQuery,
  useGetSubscriptionsQuery,
  useCreateBillingCheckoutMutation,
  useCreateAiAssistanceCheckoutMutation,
  useGetEntitlementsQuery,
  useGetContactsQuery,
  usePatchContactMutation,
  useDeleteContactMutation,
  useExportContactsCsvMutation,
  useGetTeamNoticesQuery,
  useCreateTeamNoticeMutation,
  useDeleteTeamNoticeMutation,
  useUploadMediaMutation,
} = profilesApi

export default profilesApi
