/**
 * Next.js writes sitemap values into the XML as they are. A raw "&" (a job title like "Sales &
 * Marketing", a YouTube link with ?a=1&b=2) or "<" made the whole sitemap unreadable for Google, so
 * every text and URL value is XML-escaped here.
 */
export function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
