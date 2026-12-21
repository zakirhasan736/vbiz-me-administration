import { loadPublicWish, type PublicWishFile } from '@/lib/wish/loadPublicWish'
import type { Metadata } from 'next'

type Props = { params: Promise<{ token: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params
  const wish = await loadPublicWish(token)
  return {
    title: wish ? `${wish.type} from ${wish.from}` : 'Wish not found',
    // Private link: keep it out of search engines.
    robots: { index: false, follow: false },
  }
}

function DownloadLink({ file }: { file: PublicWishFile }) {
  return (
    <a
      href={file.url}
      target="_blank"
      rel="noopener noreferrer"
      download={file.fileName}
      className="mt-1.5 inline-block text-xs font-semibold text-rose-700 underline dark:text-rose-300"
    >
      Can&apos;t play it? Open or download {file.fileName}
    </a>
  )
}

function WishFile({ file }: { file: PublicWishFile }) {
  if (file.kind === 'video') {
    return (
      <figure>
        <video controls playsInline preload="metadata" className="w-full rounded-2xl bg-black" data-testid="wish-video">
          <source src={file.url} type={file.mimeType || undefined} />
          <source src={file.url} />
        </video>
        <DownloadLink file={file} />
      </figure>
    )
  }
  if (file.kind === 'audio') {
    return (
      <figure className="rounded-2xl border border-rose-100 bg-white p-3 dark:border-white/10 dark:bg-white/5">
        <audio controls preload="metadata" className="w-full" data-testid="wish-audio">
          <source src={file.url} type={file.mimeType || undefined} />
          <source src={file.url} />
        </audio>
        <DownloadLink file={file} />
      </figure>
    )
  }
  if (file.kind === 'image') {
    return (
      <a href={file.url} target="_blank" rel="noopener noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded media on any allowed host */}
        <img src={file.url} alt={file.fileName} className="w-full rounded-2xl" data-testid="wish-image" />
      </a>
    )
  }
  return (
    <a
      href={file.url}
      target="_blank"
      rel="noopener noreferrer"
      download={file.fileName}
      className="flex items-center justify-between rounded-2xl border border-rose-100 bg-white px-4 py-3 text-sm font-bold text-rose-700 dark:border-white/10 dark:bg-white/5 dark:text-rose-300"
    >
      <span className="truncate">{file.fileName}</span>
      <span className="shrink-0 pl-3">Open</span>
    </a>
  )
}

export default async function WishPage({ params }: Props) {
  const { token } = await params
  const wish = await loadPublicWish(token)

  if (!wish) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center p-6 text-center">
        <h1 className="text-xl font-black text-slate-900 dark:text-white">This wish isn&apos;t available</h1>
        <p className="mt-2 text-sm text-slate-500">The link may be incomplete, or the wish was cancelled.</p>
      </main>
    )
  }

  const cardHref = wish.card?.slug ? `/vCard/${encodeURIComponent(wish.card.slug)}` : null

  return (
    <main className="min-h-dvh bg-rose-50/60 px-4 py-8 dark:bg-[#0b0f19]">
      <div className="mx-auto max-w-lg">
        <header className="flex items-center gap-3">
          {wish.card?.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- card photo from the card's media host
            <img src={wish.card.photo} alt="" className="h-14 w-14 rounded-full object-cover" />
          ) : null}
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-wide text-rose-700 uppercase dark:text-rose-300">{wish.type}</p>
            <h1 className="truncate text-xl font-black text-slate-900 dark:text-white">From {wish.from}</h1>
            <p className="text-xs text-slate-500">
              {wish.date} · {wish.time}
            </p>
          </div>
        </header>

        {wish.message ? (
          <p
            className="mt-5 rounded-2xl bg-white p-4 text-base whitespace-pre-wrap text-slate-800 shadow-sm dark:bg-white/5 dark:text-slate-100"
            data-testid="wish-message"
          >
            {wish.message}
          </p>
        ) : null}

        {wish.files.length ? (
          <section className="mt-5 space-y-4" aria-label="Video, audio and files">
            {wish.files.map((file) => (
              <WishFile key={file.url} file={file} />
            ))}
          </section>
        ) : null}

        <footer className="mt-8 flex flex-col items-center gap-3">
          {cardHref ? (
            <a
              href={cardHref}
              className="rounded-full bg-rose-700 px-6 py-3 text-sm font-black text-white shadow-lg hover:bg-rose-800"
            >
              View {wish.card?.name || wish.from}&apos;s card
            </a>
          ) : null}
          <p className="text-xs text-slate-400">Sent with vBiz Me</p>
        </footer>
      </div>
    </main>
  )
}
