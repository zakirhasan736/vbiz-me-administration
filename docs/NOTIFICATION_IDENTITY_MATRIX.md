# Notification Identity Matrix (scalable)

Not specific to any named user. Rules apply to every single-card owner, corporate owner, corporate team member, admin, and customer.

## Who is the direct owner of a card

| Card type                    | Direct owner (receives owner alerts)                           |
| ---------------------------- | -------------------------------------------------------------- |
| Single card                  | The user who owns the card (`profile.userId`)                  |
| Corporate owner's own card   | The corporate owner login                                      |
| Corporate team member's card | The team member login assigned to that card (`profile.userId`) |
| Unassigned corporate card    | The corporate parent (`profile.companyUserId`)                 |

Corporate parent never receives a team member's card alerts. Team member never receives the corporate parent's card alerts. Shared email is not enough.

## Phase 1 — Customer (public card)

Subscriber: visitor who Allowed notifications on that specific card (`audience = follower`).  
Preferences they choose filter content updates. Save-contact is not required.

| Event                                             | Who receives                                | Preference gate      |
| ------------------------------------------------- | ------------------------------------------- | -------------------- |
| Updated contact info                              | Followers of that card                      | contact_updates      |
| New videos or photos                              | Followers of that card                      | portfolio_updates    |
| New blog posts                                    | Followers of that card                      | news                 |
| Services section updates                          | Followers of that card                      | service_updates      |
| Professional updates                              | Followers of that card                      | business_hours       |
| Offers & promotions                               | Followers of that card                      | offers               |
| New announcements                                 | Followers of that card                      | announcement_updates |
| Theme & design updates                            | Followers of that card                      | theme_updates        |
| 1-on-1 response from owner                        | The requesting customer (their own devices) | operational          |
| Note reply from owner                             | The note author (their own devices)         | operational          |
| Wish / outreach / schedules aimed at the customer | That customer if subscribed                 | operational          |

## Phase 2 — Card owner (backoffice)

Subscriber: person who Allowed in their own backoffice on a device (`audience = owner`).  
Only devices registered against cards they directly own.

| Event                                | Who receives                              |
| ------------------------------------ | ----------------------------------------- |
| Contact saved                        | Direct owner of that card                 |
| Viewer return                        | Direct owner of that card                 |
| 1-on-1 request                       | Direct owner of that card                 |
| 1-on-1 confirmed                     | Direct owner of that card                 |
| Notes on the card                    | Direct owner of that card                 |
| Schedules                            | Direct owner (and explicit invitees only) |
| CRM new leads / CRM events           | Direct owner of that card                 |
| Wish / outreach / other owner events | Direct owner of that card                 |
| Owner test alert                     | Direct owner who sent the test            |

## Admin / staff

| Role                | Browser push                                                           |
| ------------------- | ---------------------------------------------------------------------- |
| ADMIN / SUPER_ADMIN | No routine push. Operational alerts only on cards they personally own. |
| In-app bell         | Audience-scoped; not mixed with owner card events.                     |

## Multi-device

Each Allow creates one endpoint row per device (`profileId + endpointHash`).  
Desktop, phone, tablet, or another browser can all Allow. All of them receive that person's alerts. Unsubscribe on one device does not remove the others.

## Urgency and lock screen (all types, all roles)

- Backend sends every push with `urgency: high`.
- Service worker sets `requireInteraction: true`, device timestamp, and strong vibration.
- Desktop: works in the browser after Allow.
- Android: Allow in Chrome; set Chrome battery to Unrestricted.
- iOS: Add to Home Screen, open from the icon, then Allow (iOS 16.4+).

## In-app bell

Same identity rule as push: only directly owned cards. Corporate owner does not see team-member card alerts. Team member does not see corporate-owner card alerts.
