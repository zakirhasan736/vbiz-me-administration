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
      return 'All leads'
    case 'group':
      return 'Selected leads'
    case 'one_to_one':
    default:
      return 'One lead'
  }
}

export function wishScopeHint(scope: MeetingScope): string {
  switch (scope) {
    case 'global':
      return 'Every lead of the card you picked gets it. Leads of other cards never do.'
    case 'group':
      return 'Tick the leads of this card who should get it.'
    case 'one_to_one':
    default:
      return 'Only the one lead you pick gets it.'
  }
}
