import type { HiddenOwnerMediaLists } from '@/lib/memberMediaVisibility'
import type { CardThemeConfig } from '@/lib/theme/cardThemeContract'
import type { ProfileTemplateId } from '@/redux/features/designSettings/designSettings.slice'
import type { ProfileMediaFrame, VCardDisplaySettings } from '@/types/vcardDisplaySettings'

export type VCardTheme = {
  primaryColor: string
  /** Navy / dark brand color used for secondary buttons and contrast on primary fills. */
  secondaryColor: string
  accentColor: string
  darkMode: boolean
  /** Matches Settings → Appearance typography id when synced */
  fontFamily?: string
}

export type VCardSeo = {
  metaTitle: string
  metaDescription: string
  metaKeywords: string[]
  /** Share / Open Graph / JSON-LD image for this card. */
  seoImage: string
  /** Browser tab / apple-touch favicon for this card. Empty → vBiz Me default icon. */
  faviconUrl: string
  /**
   * Explicit Add to Home Screen / PWA install icon.
   * Empty → avatar → About Me → other stills on the card.
   */
  pwaHomeScreenIconUrl: string
}

/** Per-vCard template & layout snapshot (defaults copied from account profile settings on create). */
export type ButtonShadowId = 'none' | 'soft' | 'strong' | 'hard'
/** Home buttons + social icons fill role: default keeps P/S/A roles; primary/secondary force one fill. */
export type ButtonTypeId = 'default' | 'primary' | 'secondary'

export type VCardAppearance = {
  profileTemplate: ProfileTemplateId
  layoutStyle: string
  buttonStyle: string
  cornerStyle: string
  buttonShadow?: ButtonShadowId
  /** Template Settings → Button type (home CTAs + social icons). */
  buttonType?: ButtonTypeId
}

export type VCardPersonal = {
  fullName: string
  email: string
  dob: string
  gender: string
  relationship: string
  profession: string
  designation: string
  company: string
  phone: string
  whatsapp: string
  address: string
  city?: string
  state?: string
  /** Postal / ZIP code for Address Details */
  zipCode?: string
  /** Public website URL (contact card + MyInfo Website setting) */
  website?: string
  about: string
  /** Shown on the public profile preloader (Media & Profile / intro video) */
  explainerVideoUrl?: string
}

export type VCardCustomSocialLink = {
  id: string
  name: string
  url: string
}

/** Personal → Social & Games (handles, custom links, game IDs). */
export type VCardSocial = {
  handles: Record<string, string>
  customLinks: VCardCustomSocialLink[]
  games: Record<string, string>
}

/** Personal → Extra Fields (custom My Info rows). */
export type VCardExtraField = {
  id: string
  icon: string
  name: string
  value: string
}

/** Public My Info tab: headline + Call / Text / Email buttons. Contact values come from Personal info. */
export type VCardMyInfo = {
  headline: string
  showCall: boolean
  showText: boolean
  showEmail: boolean
  callLabel: string
  textLabel: string
  emailLabel: string
  /** Snapshot of Personal phone / WhatsApp / email stored with `my_info_json`. */
  phone?: string
  whatsapp?: string
  email?: string
}

/** Resume tab document (PDF, image, DOC, etc.). */
export type VCardResumeDocument = {
  id: string
  name: string
  url: string
  type: string
  size: number
}

/** Resume tab: section title, optional summary, and uploaded documents. */
export type VCardResume = {
  title: string
  summary: string
  documents: VCardResumeDocument[]
}

/** Content & media gallery image. */
export type VCardContentMediaGalleryItem = {
  id: string
  url: string
  name: string
  /** MIME type from upload; optional for legacy / URL-only items. */
  type?: string
  /** Byte size from upload; optional for legacy / URL-only items. */
  size?: number
}

/** Content & media video entry (uploaded file or external URL). */
export type VCardContentMediaVideoItem = {
  id: string
  title: string
  url: string
}

/** Content & media tab: gallery images, videos, and optional note (`content_media_json` setting). */
export type VCardContentMedia = {
  gallery: VCardContentMediaGalleryItem[]
  videos: VCardContentMediaVideoItem[]
  note: string
}

/** Back office → Education tab entries (shown on profile Education section). */
export type VCardEducationEntry = {
  id: string
  institute: string
  degree: string
  fromDate: string
  toDate: string
  tillNow: boolean
  /** Synced from the corporate team owner. Members can add entries; they cannot delete these. */
  corporateOwned?: boolean
}

/** Back office → Experience tab entries (shown on profile Work Experience section). */
export type VCardExperienceEntry = {
  id: string
  company: string
  jobTitle: string
  description: string
  fromDate: string
  toDate: string
  tillNow: boolean
  /** Synced from the corporate team owner. Members can add entries; they cannot delete these. */
  corporateOwned?: boolean
}

/** Back office → Services tab entries (shown on profile Services section). */
export type VCardServiceEntry = {
  id: string
  type: string
  title: string
  description: string
  url: string
  featuredImage: string
  /** Drag crop for the featured image or video. */
  mediaFrame?: ProfileMediaFrame | null
  active: boolean
  /** Synced from corporate team owner — locked on team member cards. */
  corporateOwned?: boolean
}

/** Back office → Blog tab posts (shown on profile Blog section, v1 and v2). */
export type VCardGeneralPost = {
  id: string
  /** Stable React list identity; survives draft→server id remap after first autosave. */
  clientKey?: string
  category: string
  title: string
  description: string
  customUrl: string
  featuredImage: string
  /** Drag crop for the featured image or video. */
  mediaFrame?: ProfileMediaFrame | null
  date: string
  active: boolean
  /** Synced from the corporate team owner. Members can add posts; they cannot delete these. */
  corporateOwned?: boolean
}

/** Back office → FAQ tab entries (shown on profile FAQ section, v1 and v2). */
export type VCardFaqEntry = {
  id: string
  /** Stable React list identity; survives draft→server id remap after first autosave. */
  clientKey?: string
  question: string
  answer: string
  featuredImage?: string
  /** Drag crop for the featured image or video. */
  mediaFrame?: ProfileMediaFrame | null
  url?: string
  active: boolean
  /** Synced from the corporate team owner. Members can add FAQs; they cannot delete these. */
  corporateOwned?: boolean
}

/** Generic posts-backed nav section items (Mission, Reviews, Calendar, etc.). */
export type VCardSectionPostItem = {
  id: string
  /** Stable React list identity; survives draft→server id remap after first autosave. */
  clientKey?: string
  title: string
  description: string
  url: string
  featuredImage: string
  /** Drag crop for the featured image or video. */
  mediaFrame?: ProfileMediaFrame | null
  date: string
  rating: string
  location: string
  /** Regular / seller list price (shown struck through when offerPrice is set). */
  price?: string
  /** Discounted / offer price shown as the active selling price. */
  offerPrice?: string
  active: boolean
  metas?: Record<string, string>
  /** Synced from the corporate team owner. Members can add items; they cannot delete these. */
  corporateOwned?: boolean
}

/** Back office → Portfolio tab entries (shown on public Gallery section). */
export type VCardCustomTabMediaKind = 'image' | 'video' | 'canva' | 'gallery' | 'upload'

export type VCardCustomTabGalleryItem = {
  id: string
  url: string
  name: string
  kind?: VCardCustomTabMediaKind
}

export type VCardCustomTabItem = {
  id: string
  title: string
  description: string
  url: string
  mediaUrl: string
  /** Drag crop for the featured image or video. */
  mediaFrame?: ProfileMediaFrame | null
  mediaName?: string
  mediaKind?: VCardCustomTabMediaKind
  gallery?: VCardCustomTabGalleryItem[]
  active: boolean
  /** Synced from the corporate team owner. Members can view but not edit or delete. */
  corporateOwned?: boolean
}

export type VCardCustomTab = {
  /** Public nav / hash id (smart slug, e.g. `events-2`). May change when the tab is renamed. */
  id: string
  /**
   * Stable sync identity for the backend row. Survives public id renames.
   * Defaults to the first assigned `id` when omitted.
   */
  key?: string
  label: string
  items: VCardCustomTabItem[]
  /** Synced from the corporate team owner. Members keep the tab; they cannot rename or remove it. */
  corporateOwned?: boolean
}

export type VCardTabLabelOverrides = Record<string, string>

/** Per-tab public banner chrome stored as `tab_section_meta_json`. */
export type VCardTabSectionMetaEntry = {
  bannerTitle?: string
  /** Missing uses the section default; empty string hides the description. */
  bannerDescription?: string
  notes?: string
  /** Reviews tab only — public “Leave a Review” CTA target. */
  leaveReviewUrl?: string
}

export type VCardTabSectionMeta = Record<string, VCardTabSectionMetaEntry>

export type VCardPortfolioEntry = {
  id: string
  type: string
  title: string
  description: string
  imageUrl: string
  /** Drag crop for the featured image or video. */
  mediaFrame?: ProfileMediaFrame | null
  imageName?: string
  url: string
  active: boolean
  corporateOwned?: boolean
}

/** Back office → Reviews tab entries (shown on public Reviews section). */
export type VCardReviewEntry = {
  id: string
  author: string
  rating: number
  text: string
  imageUrl?: string
  /** Drag crop for the reviewer photo. */
  mediaFrame?: ProfileMediaFrame | null
  url?: string
  corporateOwned?: boolean
}

/** Back office → Skills tab: category + skill tags (persisted as SkillTag rows). */
export type VCardSkillGroup = {
  id: string
  type: string
  skills: string[]
  /** Synced from the corporate team owner. Members can add categories; they cannot delete these. */
  corporateOwned?: boolean
}

export type VCardData = {
  slug: string
  isPublic: boolean
  /**
   * Public listing (community / public card lists, landing slider, sitemap). New cards start
   * Private; a Private card still opens by its link but is hidden from lists and search engines.
   */
  isListed?: boolean
  /** Incomplete / unpublished cards appear under Draft tabs. */
  isDraft: boolean
  personal: VCardPersonal
  theme: VCardTheme
  /** Template, layout, and button styles for this card (from account defaults on create). */
  appearance?: VCardAppearance
  services?: VCardServiceEntry[]
  generalPosts?: VCardGeneralPost[]
  faqs?: VCardFaqEntry[]
  /** Posts keyed by exact PUBLIC_SECTION_NAMES / postTypeName values. */
  sectionPosts?: Record<string, VCardSectionPostItem[]>
  /** User-created flexible tabs stored with the card. */
  customTabs?: VCardCustomTab[]
  /** Display/editor label overrides keyed by nav id. */
  tabLabelOverrides?: VCardTabLabelOverrides
  /** Per-tab banner title, description, and notes keyed by nav id. */
  tabSectionMeta?: VCardTabSectionMeta
  portfolio: VCardPortfolioEntry[]
  reviews?: VCardReviewEntry[]
  skills?: VCardSkillGroup[]
  /** @deprecated Legacy field; use `social` */
  socials: unknown[]
  social?: VCardSocial
  extraFields?: VCardExtraField[]
  /** Call / Text / Email screen on the public My Info tab. */
  myInfo?: VCardMyInfo
  /** Resume tab: summary + downloadable documents (`resume_json` setting). */
  resume?: VCardResume
  /** Content & media tab: gallery + videos (`content_media_json` setting). */
  contentMedia?: VCardContentMedia
  education?: VCardEducationEntry[]
  experience?: VCardExperienceEntry[]
  /** Card Settings tab: visibility, colors, and overrides per UI element */
  displaySettings?: VCardDisplaySettings
  /** Dynamic global theme (Primary/Secondary/Accent + button & social appearance). Optional — backend `theme_config`. */
  themeConfig?: CardThemeConfig
  /** Guest-facing Live Agent on this card. Default off; persisted as `aiAssistance_checkbox`. */
  aiAssistanceEnabled?: boolean
  /** Team member card: hide corporate-owner photos on this card's editor and public page. */
  hideOwnerPhotos?: boolean
  /** Team member card: hide corporate-owner videos on this card's editor and public page. */
  hideOwnerVideos?: boolean
  /**
   * Team member card: per-section “Only show my items” for list tabs
   * (services, FAQ, custom tabs, …). Photos/videos keep dedicated keys above.
   */
  hideOwnerSections?: Record<string, boolean>
  /** Per owner photo or video hidden from this member's public card. The file stays on the owner card. */
  hiddenOwnerMedia?: HiddenOwnerMediaLists
  /** This member chose their own navbar and tabs. Owner sync does not overwrite that choice. */
  memberNavCustomized?: boolean
  /** Per-card SEO metadata used by the public card head and search previews. */
  seo?: VCardSeo
}

export type VCardListMeta = {
  views: number
  saves: number
  clickCount?: number
  shareCount?: number
  socialClicks?: Array<{ channel: string; label: string; clickCount: number }>
  /** Dashboard card image (Media & Profile) */
  avatarImageUrl: string
  /** Dashboard card cover (Background Video/Image) */
  backgroundImageUrl: string
  isActive: boolean
  isDraft: boolean
  /** Canonical lifecycle: active | inactive | paused | suspended | draft */
  status?: string
  /** Source profile id when this card was duplicated. */
  duplicatedFrom?: string | null
  /** Profile login user. On a corporate member card this is the member, not the corporate owner. */
  profileUserId?: string | null
  /** Corporate group parent. Set on member cards and on the owner card when it is linked to that account. */
  companyUserId?: string | null
  /** From the API: true only for a corporate team member card. Single cards and the owner card are false. */
  corporateMemberCard?: boolean
}

export type VCardRecord = VCardData &
  VCardListMeta & {
    id: string
    createdAt: string
    updatedAt: string
  }

export function createDefaultVCardData(overrides?: Partial<VCardData>): VCardData {
  const base: VCardData = {
    slug: '',
    isPublic: true,
    isDraft: true,
    personal: {
      fullName: '',
      email: '',
      dob: '',
      gender: 'Male',
      relationship: 'Single',
      profession: '',
      designation: '',
      company: '',
      phone: '',
      whatsapp: '',
      address: '',
      city: '',
      state: '',
      zipCode: '',
      website: '',
      about: '',
      explainerVideoUrl: '',
    },
    theme: {
      primaryColor: '#6366f1',
      secondaryColor: '#0f2c4d',
      accentColor: '#f43f5e',
      darkMode: true,
      fontFamily: 'inter',
    },
    seo: {
      metaTitle: '',
      metaDescription: '',
      metaKeywords: ['vbizme', 'vbiz me', 'virtual card', 'digital business card', 'online business card'],
      seoImage: '',
      faviconUrl: '',
      pwaHomeScreenIconUrl: '',
    },
    appearance: { ...DEFAULT_VCARD_APPEARANCE },
    services: [],
    generalPosts: [],
    faqs: [],
    sectionPosts: {},
    customTabs: [],
    tabLabelOverrides: {},
    tabSectionMeta: {},
    portfolio: [],
    reviews: [],
    skills: [],
    socials: [],
    social: { handles: {}, customLinks: [], games: {} },
    extraFields: [],
    education: [],
    experience: [],
    aiAssistanceEnabled: false,
  }
  if (!overrides) return base
  return {
    ...base,
    ...overrides,
    personal: { ...base.personal, ...overrides.personal },
    theme: { ...base.theme, ...overrides.theme },
    appearance: overrides.appearance ? { ...DEFAULT_VCARD_APPEARANCE, ...overrides.appearance } : base.appearance,
    social: {
      handles: { ...base.social!.handles, ...overrides.social?.handles },
      customLinks: overrides.social?.customLinks ?? base.social!.customLinks,
      games: { ...base.social!.games, ...overrides.social?.games },
    },
    extraFields: overrides.extraFields ?? base.extraFields,
    education: overrides.education ?? base.education,
    experience: overrides.experience ?? base.experience,
    services: overrides.services ?? base.services,
    generalPosts: overrides.generalPosts ?? base.generalPosts,
    faqs: overrides.faqs ?? base.faqs,
    sectionPosts: overrides.sectionPosts ?? base.sectionPosts,
    customTabs: overrides.customTabs ?? base.customTabs,
    tabLabelOverrides: overrides.tabLabelOverrides ?? base.tabLabelOverrides,
    tabSectionMeta: overrides.tabSectionMeta ?? base.tabSectionMeta,
    portfolio: overrides.portfolio ?? base.portfolio,
    reviews: overrides.reviews ?? base.reviews,
    skills: overrides.skills ?? base.skills,
    displaySettings: overrides.displaySettings,
    seo: overrides.seo
      ? {
          ...base.seo,
          ...overrides.seo,
          metaKeywords: overrides.seo.metaKeywords ?? base.seo!.metaKeywords,
        }
      : base.seo,
  }
}

export const DEFAULT_VCARD_APPEARANCE: VCardAppearance = {
  profileTemplate: 'v3',
  layoutStyle: 'classic',
  buttonStyle: 'solid',
  cornerStyle: 'round',
  buttonShadow: 'none',
  buttonType: 'default',
}
