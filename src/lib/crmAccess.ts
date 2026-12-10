import { isStaffRole } from '@/constants/userRole'

/**
 * Flip to true when native CRM features are ready.
 * `/crm` stays reserved and shows Coming soon while this is false.
 */
export const CRM_UI_ENABLED = true

/**
 * Who may use CRM features.
 * Owners (single / corporate / linked member) are never package-gated.
 * Every admin and super-admin can use CRM, including wish outreach to all leads.
 */
export function canSessionUseCrm(input: {
  role?: string | null
  allowedModules?: string[] | null
  /** Ignored for owners and staff — kept for call-site compatibility. */
  packageAllowsCrm?: boolean
}): boolean {
  if (isStaffRole(input.role)) return true
  return input.role === 'vcard-owner' || input.role === 'corporate-owner'
}

/**
 * Header / sidebar CRM entry for single + corporate back office.
 * Same rules as session use — owners always get a CRM button/nav link.
 */
export function canShowCrmEntry(input: {
  role?: string | null
  allowedModules?: string[] | null
  packageAllowsCrm?: boolean
  entitlementsLoading?: boolean
}): boolean {
  if (!CRM_UI_ENABLED) return false
  return canSessionUseCrm(input)
}
