'use client'

import type { DynamicPostListItem } from '@/interfaces/api/dynamicPosts.interface'
import { stripHtml } from '@/lib/api/calendar/resolveCalendarItemUrl'
import { formatGeneralPostDate } from '@/lib/vcardGeneralPosts'
import { PUBLIC_SECTION_NAMES } from '@/lib/vcardPublicSectionNames'
import { FeaturedCardMedia } from '@/profile-app/components/FeaturedCardMedia'
import { contentGridClass } from '@/profile-app/lib/contentGridClass'
import { useProfileDisplay } from '@/profile-app/lib/profileDisplayContext'
import { useResolvedSectionTitle } from '@/profile-app/lib/sectionTitleContext'
import { SectionBannerBody, V3ErrorState, V3PreviewAwareText } from '@/profile-app/sections'
import { useGetDynamicSectionQuery } from '@/redux/api'
import { cn } from '@/utils/cn'
import { ArrowUpRight, Calendar, Megaphone } from 'lucide-react'
import { motion } from 'motion/react'
function resolveAnnouncementImage(item: DynamicPostListItem): string {
  const featured = item.featuredImage.trim()
  if (featured) return featured
  return item.attachments.find((attachment) => attachment.url?.trim())?.url?.trim() ?? ''
}

function AnnouncementSkeleton() {
  return (
    <div className="w-full pb-20">
      <div className="mb-4 min-h-55 animate-pulse rounded-3xl border border-zinc-200 bg-zinc-200 dark:border-zinc-800/80 dark:bg-zinc-800" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="h-90 animate-pulse rounded-3xl border border-zinc-200 bg-zinc-200 dark:border-zinc-800/80 dark:bg-zinc-800" />
      </div>
    </div>
  )
}

function AnnouncementCard({ item, idx, accent }: { item: DynamicPostListItem; idx: number; accent: string }) {
  const imageUrl = resolveAnnouncementImage(item)
  const preview = stripHtml(item.description)
  const detailUrl = item.generalInfoUrl.trim()
  const dateLabel = formatGeneralPostDate(item.date)

  const card = (
    <motion.article
      id={String(item.id)}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: idx * 0.08 }}
      className={`group flex h-full flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white/50 shadow-sm backdrop-blur-xl transition-colors hover:bg-white/80 dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:hover:bg-zinc-900/80${detailUrl ? 'cursor-pointer' : ''}`}
    >
      <div
        className={cn(
          'relative overflow-hidden bg-zinc-100 dark:bg-zinc-950',
          (!imageUrl || !item.mediaFrame) && 'h-56'
        )}
      >
        {imageUrl ? (
          <FeaturedCardMedia
            src={imageUrl}
            alt={item.title.trim() || ''}
            frame={item.mediaFrame}
            className={item.mediaFrame ? 'w-full' : 'absolute inset-0 h-full w-full'}
            unframedHeightClassName="h-full"
            mediaClassName="h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-zinc-200 dark:bg-zinc-800">
            <Megaphone size={40} className="text-zinc-400 dark:text-zinc-500" />
          </div>
        )}
        <div className="absolute inset-0 bg-linear-to-t from-black/55 via-black/10 to-transparent" />
        <span className="vbiz-section-pill absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold tracking-wide uppercase">
          <Megaphone size={12} /> Update
        </span>
      </div>

      <div className="flex flex-1 flex-col p-6">
        {dateLabel ? (
          <span className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-500">
            <Calendar size={13} /> {dateLabel}
          </span>
        ) : null}
        {item.title.trim() ? (
          <h3 className="mb-3 text-xl leading-tight font-bold text-zinc-900 dark:text-zinc-100">{item.title}</h3>
        ) : null}
        {item.description.trim() ? (
          <div
            className="prose prose-zinc dark:prose-invert line-clamp-4 max-w-none text-sm leading-relaxed font-medium text-zinc-600 dark:text-zinc-400"
            dangerouslySetInnerHTML={{ __html: item.description }}
          />
        ) : preview ? (
          <p className="line-clamp-4 text-sm leading-relaxed font-medium text-zinc-600 dark:text-zinc-400">{preview}</p>
        ) : null}

        {detailUrl ? (
          <span className="vbiz-link mt-5 inline-flex items-center gap-2 text-sm font-bold transition-opacity group-hover:opacity-80">
            Read more <ArrowUpRight size={15} />
          </span>
        ) : null}
      </div>
    </motion.article>
  )

  if (!detailUrl) return card

  return (
    <a href={detailUrl} target="_blank" rel="noopener noreferrer" className="block h-full">
      {card}
    </a>
  )
}

export const AnnouncementSection = () => {
  const { cardOwnerId, design } = useProfileDisplay()
  const profileId = cardOwnerId?.trim() ?? ''
  const template = design?.profileTemplate === 'v1' ? 'v1' : 'v2'
  const accent = design?.accentColor ?? (template === 'v1' ? '#dcc969' : '#eab308')

  const { data, isLoading, isError } = useGetDynamicSectionQuery(
    { profileId, sectionName: PUBLIC_SECTION_NAMES.announcement },
    { skip: !profileId }
  )

  const sectionTitle = useResolvedSectionTitle(data?.sectionTitle, 'Announcement')
  const items = data?.posts ?? []
  const showInitialLoader = isLoading && items.length === 0
  const showEmptyState = !isLoading && !isError && items.length === 0

  if (!profileId) return null
  if (showInitialLoader) return <AnnouncementSkeleton />

  if (isError) {
    return (
      <div className="w-full pb-20">
        <V3ErrorState sectionTitle={sectionTitle} />
      </div>
    )
  }

  if (showEmptyState) {
    return (
      <div className="w-full pb-20">
        <div className="flex min-h-80 flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-200 bg-white/40 p-10 text-center dark:border-zinc-800/80 dark:bg-zinc-900/30">
          <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/80">
            <Megaphone size={24} style={{ color: accent }} />
          </div>
          <h2 className="vbiz-title mb-3 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {sectionTitle}
          </h2>
          <p className="max-w-md text-sm leading-relaxed font-medium text-zinc-600 dark:text-zinc-400">
            <V3PreviewAwareText published="No announcements have been published yet." />
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full pb-20">
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="vbiz-section-banner group relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-3xl border p-8 backdrop-blur-xl md:flex-row md:items-center lg:col-span-4 lg:p-10">
          <div className="pointer-events-none absolute inset-0 bg-linear-to-br from-white/10 to-transparent" />
          <div
            className="pointer-events-none absolute top-0 right-0 -mt-32 -mr-32 rounded-full p-32 blur-3xl transition-transform duration-1000 group-hover:scale-110"
            style={{ backgroundColor: `${accent}18` }}
          />
          <div className="relative z-10 w-full md:w-auto">
            <div className="mb-6 inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-[10px] font-bold tracking-wider text-zinc-600 uppercase shadow-sm backdrop-blur-sm dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:text-zinc-300">
              <Megaphone size={12} style={{ color: accent }} /> Updates
            </div>
            <SectionBannerBody
              fallbackTitle={sectionTitle}
              fallbackDescription="Latest announcements and updates shared on this profile."
              titleClassName="mb-4 max-w-2xl text-2xl leading-[1.1] font-bold tracking-tight text-zinc-900 sm:text-4xl lg:text-4xl dark:text-zinc-100"
              descriptionClassName="max-w-xl text-base leading-normal font-medium text-zinc-600 dark:text-zinc-400"
            />
          </div>
        </div>
      </div>

      <div className={cn('relative z-20 mt-4', contentGridClass(items.length, 'md:grid-cols-2 lg:grid-cols-3'))}>
        {items.map((item, idx) => (
          <AnnouncementCard key={item.id} item={item} idx={idx} accent={accent} />
        ))}
      </div>
    </div>
  )
}
