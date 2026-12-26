/** Query names the backend puts on owner alert links. Keep in step with `buildOwnerItemPath`. */
export const ALERT_ITEM_PARAMS = ['lead', 'contact', 'note', 'request', 'event', 'inquiry', 'review', 'brief'] as const

export type AlertItemKind =
  'lead' | 'contact' | 'note' | 'request' | 'meeting' | 'wish' | 'work_note' | 'announcement' | 'brief'

export type AlertItemTarget = { kind: AlertItemKind; id: string }

export function alertItemFromSearch(params: URLSearchParams): AlertItemTarget | null {
  const lead = params.get('lead')?.trim()
  if (lead) return { kind: 'lead', id: lead }
  const contact = params.get('contact')?.trim()
  if (contact) return { kind: 'contact', id: contact }
  const note = params.get('note')?.trim()
  if (note) return { kind: params.get('tab') === 'work_notes' ? 'work_note' : 'note', id: note }
  const request = params.get('request')?.trim()
  if (request) return { kind: 'request', id: request }
  const event = params.get('event')?.trim()
  if (event) return { kind: params.get('tab') === 'calendar' ? 'meeting' : 'wish', id: event }
  const announcement = params.get('announcement')?.trim()
  if (announcement) return { kind: 'announcement', id: announcement }
  if (params.get('brief') === 'today') return { kind: 'brief', id: 'today' }
  return null
}
