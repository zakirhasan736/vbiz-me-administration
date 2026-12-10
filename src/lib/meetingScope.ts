import type { MeetingScope } from '@/types/meeting'

export function deriveOwnerAudience(
  ownerRole?: string | null,
  companyUserRole?: string | null
): 'single' | 'corporate' {
  if (ownerRole === 'corporate-owner' || companyUserRole === 'corporate-owner') return 'corporate'
  return 'single'
}

export function meetingScopeLabel(scope: MeetingScope): string {
  switch (scope) {
    case 'global':
      return 'Global schedule'
    case 'group':
      return 'Group schedule'
    case 'one_to_one':
    default:
      return 'One-to-one schedule'
  }
}

/** Wish & Outreach targeting labels (CRM leads, not meeting schedule types). */
export function wishScopeLabel(scope: MeetingScope): string {
  switch (scope) {
    case 'global':
      return 'Global wish'
    case 'group':
      return 'Grouped wish'
    case 'one_to_one':
    default:
      return 'Single wish'
  }
}

export function wishScopeHint(scope: MeetingScope): string {
  switch (scope) {
    case 'global':
      return 'Sends the wish text to every lead in CRM, including when you are signed in as admin. Image, audio, and video are optional.'
    case 'group':
      return 'Pick the leads who should receive it. Only the wish text is required.'
    case 'one_to_one':
    default:
      return 'Pick one lead, or one card to reach that card’s saved leads. Only the wish text is required.'
  }
}
