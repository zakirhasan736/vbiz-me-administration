# Push, email and text notifications — fix log

**Period:** 2026-12-21  
**Repos:** `vbiz-me-administration` (app, back office, public card, service worker) and `vbiz-me-backend` (API)  
**Status:** every pull request below is merged and deployed, except backend #55 and admin #78 (open at the time of writing).

This log explains what was wrong with notifications, why, what was changed (files and pull requests), and how the
system works now. Related docs: [`NOTIFICATION_IDENTITY_MATRIX.md`](./NOTIFICATION_IDENTITY_MATRIX.md) (who receives
what) and [`PUSH_DEPLOY_CHECKLIST.md`](./PUSH_DEPLOY_CHECKLIST.md) (VAPID keys and deploy).

---

## 1. Summary

Card owners were not reliably getting push alerts, especially on the lock screen. There was not one single bug but
several, on different devices:

| #   | Problem the owner saw                                                                             | Root cause                                                                                                                                                                                      | Fixed in                                        |
| --- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 1   | iPhone/Mac: a second alert (another visitor, another save, a wish) never appeared or made a sound | All alerts of the same type for a card shared one notification **tag**, so Safari silently replaced the earlier one                                                                             | admin #65                                       |
| 2   | iPhone owners got no owner alerts at all                                                          | Owners had added their **public card** to the Home Screen. On iPhone each Home Screen app has its own storage and push subscription, so that icon only ever registered as a customer (follower) | admin #64, #69, #70, #71, #72; backend #51      |
| 3   | iPhone: tapping Allow on first login sometimes did nothing                                        | The back office asked for permission automatically on load. iPhone only shows the prompt from a tap and can answer "denied" otherwise                                                           | admin #68                                       |
| 4   | Alerts stopped on a device for good                                                               | The bell's "Unsubscribe push" button turned alerts off with no way to turn them back on (dead end); the new settings screen repeated it                                                         | admin #62                                       |
| 5   | Android Chrome showed "Possible spam" instead of the alert                                        | Chrome's on-device spam check reads the alert text. Alerts quoted customers' free text, emails, phone numbers and links                                                                         | backend #46, #48, #50, #47; admin #63, #65, #70 |
| 6   | Two alerts for one contact save, and the wrong name                                               | The form save and the contact-file download each sent a push                                                                                                                                    | backend #47                                     |
| 7   | Emails looked like they came from Zoho                                                            | No sender name, no branding                                                                                                                                                                     | backend #49                                     |
| 8   | Too many texts                                                                                    | Texts went out for many event types                                                                                                                                                             | backend #52                                     |
| 9   | Owners could not pick which alerts they get                                                       | No per-channel setting                                                                                                                                                                          | backend #53, admin #74                          |

---

## 2. Fixes in detail

### 2.1 Alerts silently replacing each other (lock screen) — admin #65

- **File:** `public/sw.js` (push handler).
- **Before:** `tag = vbiz-{card}-{type}` when the backend sent no `eventId`. Safari (iPhone and Mac) uses the
  notification options without `renotify`, so a new alert with the same tag replaced the old one **without sound or
  banner**.
- **After:** owner alerts without an event id are tagged by a hash of their title + body
  (`textHash(...)`). An identical copy delivered twice still collapses; a different alert always shows on its own.
- **Test:** `src/lib/push/serviceWorker.push.test.ts` ("keeps different owner alerts … as separate notifications").

### 2.2 iPhone: the Back Office must be its own Home Screen app — admin #64, #69, #70, #71, #72; backend #51

- **Why:** iPhone allows web push only from a Home Screen web app, and every Home Screen icon is isolated. An owner
  who installed their public card (`/vCard/{slug}`) got customer alerts there, never owner alerts.
- **What changed:**
  - `src/components/BackofficeAppInstall.tsx` — install steps per platform (iPhone Safari/Chrome, Android one-tap
    Install, Mac Safari "Add to Dock"), plus "your public card's icon is for customers".
  - `src/components/BackofficeInstallNudge.tsx` — pop-up 20 s after the back office opens (after the Allow pop-up).
    iPhone: a permanent banner "Alerts are off on this iPhone…" and the pop-up returns every 5 minutes until
    installed. Android: at most once a day.
  - `src/profile-app/components/SaveCardPwaModal.tsx` — a signed-in owner viewing their own card is told that icon
    is for customers, with a link to alert setup.
  - `src/app/backoffice.webmanifest/route.ts`, `src/lib/pwa/backofficeManifest.ts` — the installed app is named
    **"Backoffice - {card name}"**.
  - `src/app/backoffice-icon/[size]/route.ts`, `src/lib/pwa/renderPublicCardIcon.tsx` (`renderProfilePhotoIcon`) — the
    app icon is the **back-office profile photo**, then the card photo, then the vBiz Me logo. Photo URLs are
    fetched only over https from our media hosts, never localhost/IPs, redirects refused.
  - `src/components/BackofficeAppIdentity.tsx` — points the manifest, `apple-touch-icon` and
    `apple-mobile-web-app-title` at the owner's own card.
  - backend `src/services/profile.service.ts`, `src/zodValidation/profile.zod.ts` — `GET /profiles?scope=owned`
    returns only the user's own cards (admins otherwise list every card, so the owner's card was not found and the
    logo stayed).
- **Note:** iPhone saves the icon and name at "Add to Home Screen" time. Owners who installed earlier should remove
  and re-add the icon (then sign in and tap Allow again).

### 2.3 iPhone permission only from a tap — admin #68

- **File:** `src/components/DashboardPushPrompt.tsx`.
- **Before:** on load the pop-up opened and immediately called `Notification.requestPermission()`.
- **After:** on iOS the pop-up waits for the **Allow notifications** tap, which asks Safari directly. Android and
  desktop unchanged.
- **Test:** `src/components/DashboardPushPrompt.test.tsx`.

### 2.4 No more "alerts off forever" dead end — admin #62

- **Files:** `src/components/NotificationCenter.tsx` (bell), `src/components/NotificationsSettings.tsx`
  (Settings → Notifications), `src/lib/push/registerOwnerPush.ts`.
- **Before:** "Unsubscribe push" in the bell turned everything off on that device, and once the browser permission was
  granted there was no button to turn it back on. A device also counted as registered when the server had skipped it.
- **After:** "Alerts are off on this device — turn back on" button; "Turn off on this device" asks for confirmation
  first; registration only counts when the server saved the device (`savedOnServer`). The settings screen got the same
  states plus an "unsupported browser" state.
- **Tests:** `NotificationCenter.test.tsx`, `NotificationsSettings.test.tsx`.

### 2.5 Chrome Android "Possible spam" — backend #46, #47, #48, #50; admin #63, #65, #70

Chrome on Android runs an on-device model over each alert's **title, body and button text** and may show
"Possible spam" first. A website cannot switch this off; the per-phone switch is **"Always allow"** on the warning.

- **Copy rules now applied to every alert type** (`src/utils/pushRecipientCopy.ts`, `src/utils/savedContactPush.ts`):
  who it is from + which card + one short action. **Never** quoted free text, email addresses, phone numbers, links
  or URLs in a push title, body or button. Full details stay in the inbox, email and back office.
- **Backend changes:** 1-on-1 request (`oneOnOne.service.ts`): "1-on-1 request on {card}" / "{name} sent a 1-on-1
  request through your vBiz Me card…"; visitor note (`publicCard.service.ts`); wish to lead
  (`crmReminder.service.ts`, link moved from text to the push URL); wish delivered, CRM notes, note replies
  (`profile.service.ts`), fallbacks.
- **Service worker (`public/sw.js`):** no `Open · /dashboard/…` or `vbizme.com/vCard/…` line; button text
  "View details" / "View card".
- **In-app help:** `ChromeAlwaysAllowTip` (in `BackofficeInstallNudge.tsx`) in the Android pop-up and in
  Settings → Notifications.

### 2.6 One alert per contact save, with the saver's name — backend #47

- **File:** `src/services/publicCard.service.ts`, new `src/utils/savedContactPush.ts`.
- **Before:** the Save Contact form and the .vcf download each pushed ("Jane … interacted with Michaelangelo" and
  "An anonymous visitor downloaded…").
- **After:** the download alert waits 4 s and is skipped when the same visitor (`guestId`) saved the form in the last
  10 minutes. Copy: "Jane Doe saved your contact" / "New lead: Jane Doe" / "Someone saved your contact".
- **Test:** `src/test/savedContactPush.test.ts`.

### 2.7 Branded emails — backend #49

- **Files:** `src/utils/emailBranding.ts`, `src/services/cardEmailBranding.service.ts`, `src/utils/auth.utils.ts`
  (`sendEmail`), plus owner/customer/1-on-1/meeting email senders.
- Sender name **"vBiz Me"** (owner alerts) or **"{card name} via vBiz Me"** (emails to customers). Every email starts
  with the vBiz Me logo, then the card's photo and name. Optional env `MAIL_FROM_NAME`, `MAIL_FROM_ADDRESS` (must be a
  verified Zoho alias of `ZOHO_EMAIL_USER`).

### 2.8 Text (SMS) rules — backend #52

Texts go out **only** for:

| Topic              | Who gets the text                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------- |
| 1-on-1             | Request → owner · times proposed → customer · confirmed → owner · moved/cancelled → customer |
| Wish & Outreach    | The person the wish is for, at the send time                                                 |
| Returning customer | Owner, once per person per day, only if they saved the contact on an earlier day             |

Removed: texts for contact saves/leads, notes, "wish delivered", wish scheduled/moved notices, schedule booked and
schedule reminders. Every event is emailed (name-only and anonymous saves now too).
Files: `publicCard.service.ts`, `crmReminder.service.ts`, `crmEvent.service.ts`, `meeting.service.ts`,
`src/utils/returningSavedGuest.ts` (`returningGuestShouldText`).

### 2.9 Owners choose their channels — backend #53, admin #74

- **Backend:** `User.alertEmail`, `alertSms`, `alertPush` (default on), migration
  `prisma/migrations/20261221180000_owner_alert_switches`; `GET/PATCH /auth/alert-preferences`;
  `src/services/ownerAlertPrefs.service.ts`. Checks in `sms.service.ts` (no SMS credit used when off),
  `push.service.ts` (test alert still goes), `exactOwnerNotify.service.ts`, `oneOnOne.service.ts`,
  `meeting.service.ts`.
- **App:** Settings → Notifications → **How you get alerts** (`src/components/settings/AlertChannelSwitches.tsx`,
  `src/redux/features/alertPrefs/alertPrefs.api.ts`).
- Never affected: sign-in codes, password and billing emails, messages to customers, the in-app bell.

### 2.10 Related improvements in the same period

- admin #66 — live countdowns (1-on-1 requests and confirmed meetings, schedules, announcements) and a required
  "I confirm this sends at {time} {zone}" tick before scheduling a wish (`src/components/LiveCountdown.tsx`,
  `CreateCrmEventModal.tsx`). Wish delivery is exact to the second (`crmWishScheduler.ts`, unchanged).
- admin #67, #73 — Card Settings colors for the My Info popup and the Notes popup (light and dark).

---

## 2.11 Event coverage audit and lead-note alerts — backend #54

Every owner event was traced from where it happens to the owner's Backoffice devices (browser or Home Screen
app). Each sends an **owner-type push** (`save_contact`, `viewer_return` or `meeting_alert`, shown by
`public/sw.js` as a lock-screen alert that stays until dismissed, `urgency: high`) plus **email** and the
**bell**:

| Event                                                           | Push | Email | Text         | Source                                                |
| --------------------------------------------------------------- | ---- | ----- | ------------ | ----------------------------------------------------- |
| New contact save / new CRM lead                                 | ✓    | ✓     | –            | `publicCard.service.ts` (`savedContactPush`)          |
| Contact upgraded to a lead                                      | ✓    | ✓     | –            | `publicCard.service.ts`                               |
| Anonymous contact download                                      | ✓    | ✓     | –            | `publicCard.service.ts`                               |
| Returning customer                                              | ✓    | ✓     | ✓ once a day | `publicCard.service.ts`                               |
| Note left on the card                                           | ✓    | ✓     | –            | `publicCard.service.ts`                               |
| Lead added to your card by someone else                         | ✓    | ✓     | –            | `crm.service.ts`                                      |
| Lead note by someone else (new in #54)                          | ✓    | ✓     | –            | `leadNote.service.ts`                                 |
| CRM work note (owner / assignee)                                | ✓    | ✓     | –            | `workNote.service.ts`                                 |
| 1-on-1 request / confirmed                                      | ✓    | ✓     | ✓            | `oneOnOne.service.ts`                                 |
| Wish & Outreach delivered (owner)                               | ✓    | ✓     | –            | `crmReminder.service.ts`                              |
| Wish & Outreach received (lead)                                 | ✓\*  | ✓     | ✓            | `crmReminder.service.ts` (\*if the lead uses vBiz Me) |
| Wish scheduled / moved / cancelled on your card by someone else | ✓    | ✓     | –            | `crmEvent.service.ts`                                 |
| Schedule starting                                               | ✓    | ✓     | –            | `crmReminder.service.ts`                              |

- **Gap fixed:** CRM lead notes never alerted anyone. A note added on a lead by someone else (company owner,
  staff, teammate) now alerts the card's direct owner (push + email + bell). Owners' own actions never alert
  themselves.
- **Guard:** `src/test/ownerEventCoverage.test.ts` fails if any event above stops sending an owner push or an
  email.

---

## 2.12 Alerts pop up over the screen (heads-up) — admin #76

**What was wrong:** on Android, owner alerts reached the lock screen and the notification bar but did not slide
down over the app in use, the way WhatsApp or SMS do.

**Why:** Android decides this per app and per alert category ("Pop on screen"). Website and Home Screen app alerts
get a category that shows in the bar and on the lock screen but does not pop up until the phone's owner turns it on
once. A website cannot change that setting. The push already asks for everything a site can (`urgency: high`,
`silent: false`, `renotify: true`, vibration, `requireInteraction: true`).

**What changed:** `src/components/PopOnScreenTip.tsx` shows the steps (Android: press and hold an alert → ⚙ →
Alerting + Pop on screen; Samsung: Alert + Show as pop-up; iPhone: Banners on, Persistent, Immediate delivery).
It appears in Settings → Notifications and in the Android install pop-up, and the "Send test alert" result points
to it. Files: `PopOnScreenTip.tsx`, `PopOnScreenTip.test.tsx`, `NotificationsSettings.tsx`,
`BackofficeInstallNudge.tsx`.

## 2.13 Public card and Backoffice on the same phone (known limit, no code change)

**What happens:** on an Android phone with the Backoffice app installed, opening a public card in Chrome shows
"Open in app" / "already installed" instead of letting you install the card.

**Why:** both live on `app.vbizme.com`. The Backoffice app covers the whole address (`scope: '/'`, needed because
Backoffice, CRM and corporate pages sit at the root), and Chrome on Android opens any page inside an installed
app's address in that app. It does not allow a second app nested inside the first on the same address.

**Who it affects:** only people with the Backoffice installed on that phone (card owners and staff). Customers
never install the Backoffice, so they can add any public card normally.

**Permanent fix if needed:** serve public cards from their own address (for example `card.vbizme.com/vCard/...`),
keeping `app.vbizme.com` for the Backoffice. That is a hosting and DNS change, and old card links on
`app.vbizme.com` would need to keep working or redirect.

---

## 2.14 Wish & Outreach media reaches the lead — backend #55, admin #78

**What was wrong:** leads got the wish text but not the video, audio, recordings or attachments.

- Text: every file went in as a long storage link. With two or more files the text passed 320 characters and the
  end was cut off, links included. Carriers also often filter texts that carry raw storage links.
- Email: plain links to raw files. Push: no media, and a tap opened only the first file.
- Recordings were `.webm` (Chrome's default), which many phones, especially iPhones, cannot open from a link.

**What changed:**

- Every delivered wish has a signed page, `https://app.vbizme.com/wish/{id}.{signature}`, with the card photo and
  name, the message, a player for each video, audio and recording, photos, files, and a download link under each
  player. The signature means nobody can open other wishes by guessing ids. Only delivered, not-cancelled wishes
  show. Not indexed by search engines.
- Text: one short link plus what's inside ("Includes a video, audio and a photo."), so it always fits.
- Email: photos shown in the email; Watch video / Play audio buttons open the page (email apps cannot play media);
  files link directly; an "Open your wish" button.
- Push: opens the wish page; the first photo shows as the big picture on Android and Windows.
- New recordings are MP4 when the browser can record it (Chrome 126+, Safari), so they play on iPhone.

**Files:** backend `src/utils/wishLink.ts`, `src/utils/wishEmail.ts`, `src/services/wishPage.service.ts`,
`src/services/crmReminder.service.ts`, `src/services/exactOwnerNotify.service.ts`,
`src/controller/public.controller.ts`, `src/router/public.route.ts`, test `src/test/wishMediaDelivery.test.ts`;
admin `src/app/wish/[token]/page.tsx`, `src/lib/wish/loadPublicWish.ts`, `src/lib/media/mediaRecorderMime.ts`,
`src/app/robots.ts`, test `src/lib/wish/loadPublicWish.test.ts`.

**Note:** wishes already sent before this deploy still have the old links. New wishes, and scheduled wishes that
go out after the deploy, use the wish page.

---

## 2.15 Record audio and video in announcements — admin #79

**Request:** announcements only took an uploaded GIF, video or audio file. Owners wanted the same in-browser
recording as Wish & Outreach.

**What changed:** `MediaFileUploader` has an opt-in `recordable` prop that shows Record audio and Record video
(the Wish & Outreach recorders, `CrmAudioRecorder` and `CrmVideoRecorderModal`) under the upload box. A recording
is uploaded like a picked file and replaces the current one. It is on for global announcements, corporate
announcements and card notices. Upload, URL paste and GIFs work as before.

**Files:** `src/components/media/MediaFileUploader.tsx`, `src/components/media/MediaFileUploader.test.tsx`,
`src/components/admin/AdminAnnouncements.tsx`, `src/components/dashboard/corporate/CorporateControlsHub.tsx`,
`src/components/dashboard/vcard/NoticeModal.tsx`.

---

## 2.16 Wishes reach only the chosen leads; recordings play with sound — backend #56, admin #81

**What was wrong:**

- A wish sent to one person reached every lead of the card. The single-wish picker listed cards (the owner's
  name), and the server treated "single wish + card, no lead" as "every lead of that card". For a super admin,
  "Global" meant every lead on the platform.
- Recordings had no sound or didn't play on many phones. Chrome records WebM (VP8/Opus), or VP9/Opus inside MP4,
  which iPhones play silently or not at all. The announcement preview also started muted.

**How sending works now** (every send type stays inside one card's own CRM):

| Send to        | Who receives it                                    | Required                             |
| -------------- | -------------------------------------------------- | ------------------------------------ |
| One lead       | Exactly the one lead picked                        | Card + one lead                      |
| Selected leads | Exactly the leads ticked, all from that card       | Card + at least one lead             |
| All leads      | Every lead (with email or phone) of that card only | Card + ticking "send to all N leads" |

The picker lists only that card's leads, never card owners or teams. It is searchable, loads 50 at a time with no
cap, and shows who will get the wish and how (email/text) before sending. Every account type gets all three.

**Sound:** the backend converts every uploaded or recorded video/audio that isn't phone-safe to MP4 with H.264 video
and AAC sound (audio-only: `.m4a`) using `ffmpeg-static`. Files that already play everywhere (H.264/AAC, MP3) are
kept. Over 150 MB, or if conversion fails, the original is kept, so uploads never fail. The recorder no longer asks
Chrome for plain `video/mp4`. The preview plays with sound. This covers wishes and announcements (global,
corporate, card notices), and every channel (wish page from text, email and push; announcement banner → "Click to
view" popup).

**Tested:** a real Chrome recording (test mic/camera) with the new recorder settings came out of the server
conversion as H.264 + AAC with sound at full length.

**Files:** backend `src/services/crmEvent.service.ts`, `src/zodValidation/crmEvent.zod.ts`,
`src/utils/playableMedia.ts`, `src/router/media.route.ts`, `package.json`, `yarn.lock`, tests
`playableMedia.test.ts`, `wishRecipients.test.ts`, `crmWishOutreachDelivery.test.ts`; admin
`src/components/crm/CreateCrmEventModal.tsx`, `src/components/crm/WishLeadPicker.tsx`,
`src/lib/buildCreateCrmEventPayload.ts`, `src/lib/meetingScope.ts`, `src/views/CrmWorkspace.tsx`,
`src/lib/media/mediaRecorderMime.ts`, `src/lib/media/uploadMediaWithProgress.ts`,
`src/components/media/MediaFileUploader.tsx`, test `CreateCrmEventModal.test.tsx`.

**Note:** recordings uploaded before this deploy stay in their old format. Re-record or re-upload them to fix
their sound.

---

## 2.17 Global announcements: single, selected cards or all, with several files — admin #83

**Request:** send global announcements to one card owner, a group of card owners, or everyone, and attach
recorded video and audio (with sound) and GIFs in the same announcement.

**What changed:**

- Send to: All users / Single card / Selected cards. Selected cards creates one card-specific announcement per
  owner, so each card shows the banner and each owner gets their own push and email, the same as a single-card
  send.
- Up to 6 files per announcement in any mix: uploaded GIF, video or audio, and recorded video or audio. Each can be
  played back with sound before sending. Recordings are converted to H.264/AAC MP4 on the server (2.16).
- Banner → Click to view shows every file in the popup. Only the first starts by itself.
- Stored in `meta.mediaList`. `mediaUrl`/`mediaKind` keep the first file for older readers (corporate and card
  notices still use one file each).

**Files:** `src/components/admin/AdminAnnouncements.tsx`, `src/components/media/AnnouncementMediaListEditor.tsx`,
`src/lib/announcementMedia.ts`, `src/components/AnnouncementMediaOverlay.tsx`, `src/components/AnnouncementBanner.tsx`,
`src/components/PublicAnnouncementBanner.tsx`, tests `src/lib/announcementMedia.test.ts`,
`src/components/AnnouncementMediaOverlay.test.tsx`.

---

## 2.18 Scheduled wishes stay a surprise — backend #57

**What was wrong:** leads got an email about a scheduled wish before its send time. Scheduling created a calendar
event (Zoho/Google) with the lead as the invited guest, so the calendar emailed the lead an invitation right away
and reminders before the event.

**What changed:** the wish's calendar event goes on the card owner's calendar only, on create and on reschedule
(`wishCalendarAttendee` in `src/services/crmEvent.service.ts`). Leads now hear nothing until the wish arrives:

- Send now: delivered in the same request.
- Scheduled: delivered on the exact second (`crmWishScheduler`, claimed only once the time has passed).
- Moved or cancelled: only the card owner is told.

**Files:** `src/services/crmEvent.service.ts`, test `src/test/wishNoEarlyNotice.test.ts`.

**Note:** wishes scheduled before this deploy already sent their invitation. They are left as they are, because
removing the lead would email them a cancellation.

---

## 2.19 Wishes reach the lead's phone by push; alerts pop over the screen — backend #58, admin #84

**What was wrong:**

- Leads got wishes by email and text but never by push. Wish delivery pushes to the phone linked to the saved
  contact, but the card never linked one: it sent neither the phone's push address when saving the contact, nor
  the visitor id when allowing notifications.
- Alerts reached the lock screen and notification bar but did not slide over the app in use. This is a per-app
  phone setting that websites can't change. Xiaomi, Redmi and POCO (MIUI/HyperOS) keep "Floating notifications"
  off per app by default.

**What changed:**

- Saving the contact sends this phone's push address; allowing notifications sends the visitor id; every card
  visit's status check sends it too. Either order links the phone, and visitors who did both before this fix are
  linked on their next visit. From then on, wishes arrive on the lead's lock screen and notification bar as well.
- The "pop up over the screen" steps show Xiaomi/Redmi/POCO first on those phones (Settings → Notifications &
  status bar → App notifications → app → Floating notifications + Lock screen notifications), and the matching
  switch names for other brands. Owners see them in Settings → Notifications; card visitors on Android see them
  after allowing notifications.

**Files:** backend `src/services/push.service.ts`, `src/controller/public.controller.ts`, test
`src/test/wishLeadPushLink.test.ts`; admin `src/profile-app/lib/saveGuestUser.ts`,
`src/profile-app/lib/pushNotifications.ts`, `src/components/PopOnScreenTip.tsx`,
`src/profile-app/components/NotificationFollowModal.tsx`, `src/lib/push/iosPushGuidance.ts`, tests
`saveGuestUser.test.ts`, `PopOnScreenTip.test.tsx`.

**Limits:** push only reaches leads who allowed notifications on the card on that phone (leads added by hand, or
who never allowed, get email and text). The floating banner needs the phone setting turned on once.

---

## 2.20 Every contact save alerts the owner, repeat saves included — backend #59

**What was wrong:** a save that matched an existing contact (same phone/browser, email or phone) returned with no
owner alert unless the contact became a lead, and the contact file download then skipped its alert because that
contact was just updated. Anyone saving a second time, including owners testing on their own phone, got no push.

**What changed:** repeat saves alert the owner by push, inbox and email ("Ada saved your contact again"). One save
tap reports twice (form + contact file), so each contact alerts at most once per 2 minutes
(`meta.ownerSaveAlertAt`). New saves, lead upgrades and anonymous downloads are unchanged.

**Files:** `src/services/publicCard.service.ts`, `src/utils/savedContactPush.ts`, tests
`src/test/repeatContactSave.test.ts`, `src/test/ownerEventCoverage.test.ts`.

---

## 2.21 Required pop-up alert setup when the installed app opens — admin #88

**Request:** when the installed Backoffice or public card app opens, make the pop-up alert setting required
(Xiaomi: Floating notifications).

**What changed:** `FloatingAlertSetupGate` shows the phone-specific steps (Xiaomi/Redmi/POCO first on those phones,
then Samsung, other Android and iPhone) in the installed app once notifications are allowed. A website can't read
or change that setting, so the screen comes back every time the app opens until the person taps "I turned it on"
(stored per app). It never shows in a browser tab, on desktop, or in the editor preview.

**Files:** `src/components/FloatingAlertSetupGate.tsx`, `src/components/Layout.tsx`,
`src/profile-app/components/ProfileHomeModals.tsx`, test `src/components/FloatingAlertSetupGate.test.tsx`.

## 2.22 Public / Private listing switch per card — backend #60, admin #87

**Request:** a Public / Private switch next to Visibility. Private cards open by link but are hidden from community
and public card lists, the landing slider and the sitemap, and are not indexed by Google. New cards start Private.

**What changed:**

- Backend: `Profile.isListed` (default false). The migration sets every existing card to Public. `GET /public-cards`
  (community page, public card tabs, Global Connection, sitemap, llms.txt) returns only Public cards; the landing
  slider skips Private ones; card update accepts `isListed`; card data carries `is_listed`.
- Admin: a Listing switch (Private / Public) under Visibility on owner and staff card tiles. Private card pages and
  video pages are `noindex`, and their `llms.txt` returns 404.

**Files:** backend `prisma/schema.prisma`, `prisma/migrations/20261222180000_card_public_listing`,
`src/services/publicCard.service.ts`, `src/services/landingDemoCard.service.ts`, `src/services/profile.service.ts`,
test `src/test/cardPublicListing.test.ts`; admin `src/components/dashboard/vcard/VCardTeamCard.tsx`,
`src/components/dashboard/vcard/VCardVisibilityToggle.tsx`, `src/components/admin/AdminDirectoryVCardTeamCard.tsx`,
`src/lib/seo/publicCardSeo.ts`, `src/lib/seo/loadPublicCardVideoPage.ts`, `src/app/vCard/[slug]/video/page.tsx`,
`src/app/vCard/[slug]/llms.txt/route.ts`, types, tests.

---

## 2.23 Corporate colors come only from the owner card — backend #61, admin #91

**Request:** in corporate groups no team card should be able to change its colors. The corporate owner card is the
only place colors are set, and its changes apply to every linked team card automatically, like other shared
content. vBiz Me admins can't change a team card's colors either, but admin changes to the owner card flow down.

**What was wrong:** the corporate sync treated theme and Card Settings colors as personal, so team cards kept and
edited their own colors.

**What is shared (owner → team) vs personal:**

| Shared                                                                                                 | Personal                                 |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| Theme colors (light/dark, default mode)                                                                | Template, layout, corner style, font     |
| Component colors and styles (buttons, social icons, banners, content/review/FAQ cards, top nav, About) | Wallpaper image/video                    |
| Wallpaper colors (fill, gradient, pattern, overlay)                                                    | Field content: values, media, visibility |
| Brand colors in `theme_json`                                                                           |                                          |
| Every Card Settings field's colors (My Info buttons, links, icons, Home, My Info and Notes popups)     |                                          |

**What changed:**

- Backend: when the owner card's colors are saved (by the owner or an admin), they are copied to every linked team
  card. A team card's save replaces any color in it with the owner's colors (no admin exception). On server start,
  every existing team card is made to match its owner once (idempotent).
- Back Office: on team cards, every color control in Card Settings is locked, with a note that colors come from the
  owner card. Members can still switch to their own background image/video and edit info, links and visibility.
  The owner card shows that its colors apply to all team cards.

**Files:** backend `src/utils/corporateColors.ts`, `src/services/corporateColors.service.ts`,
`src/services/profile.service.ts`, `src/server.ts`, test `src/test/corporateColors.test.ts`; admin
`src/components/color/corporateColorLock.tsx`, `src/components/color/CustomColorPicker.tsx`,
`src/components/VCardSetting.tsx`, test `src/components/color/corporateColorLock.test.tsx`.

---

## 2.24 Alerts that stop after a while, and admins who never get them

**What was wrong:**

1. **Alerts worked, then stopped.** Browsers sometimes give a phone a new push address. The service worker reports the
   new address to `/api/push/rotate`, but the app's proxy did not list `rotate` as an allowed path and answered 404.
   The server kept sending to the old address until the owner next opened the back office, or the customer the card.
2. **An admin's own phone was never registered.** Registration asked for the first 100 cards, then kept the ones the
   signed-in user owns. Admins list every card on the platform, most recently updated first, so with more than 100
   cards their own could be missing. No card found means no device registered and no owner push. The bell, Settings →
   Notifications and the card's install pop-up looked cards up the same way.

**What changed:**

- The proxy forwards `rotate`. A test checks every push path the app calls is allowed, so this can't recur unnoticed.
- All four places ask the API for `scope=owned` (only the user's own cards, admins included), up to 500.

**Files:** `src/app/api/push/[...path]/route.ts`, `src/lib/push/registerOwnerPush.ts`,
`src/components/NotificationCenter.tsx`, `src/components/NotificationsSettings.tsx`,
`src/profile-app/components/SaveCardPwaModal.tsx`, tests `src/app/api/push/pushProxyRoutes.test.ts`,
`src/lib/push/fetchOwnedProfileIds.test.ts`.

**After deploy:** open the back office once on each device (iPhone: from the Backoffice Home Screen icon) so it
registers again, then Settings → Notifications → Send test alert and lock the phone.

**Not checked here:** delivery on real phones, and the live server's VAPID keys and logs.

---

## 2.25 Back Office and customer card alerts fully separate; pop-up check with a test alert

**What was wrong:**

- The Back Office and each public card were already two apps, but on Android and desktop they shared one push address
  per browser. An owner's phone counted as "following" the owner's own card, and unfollowing a card there could
  switch off Back Office alerts. Tapping an alert could also open it in the wrong app's window.
- The pop-up (floating) alert screen could be confirmed without checking that it worked.

**What changed:**

- **Back Office:** all owner alerts (contact saves, return visits, 1-on-1, notes, wishes, schedules). Service worker
  scope `/`, as before. No owner has to register again.
- **Customer card:** card updates, announcements, wishes and replies. New follows on Android and desktop get their own
  registration (`/vCard/{slug}`) and push address. Existing followers keep working on the old address. iPhone and
  Safari are unchanged, because each Home Screen app there is already isolated.
- Unfollowing a card never touches Back Office alerts. Owners are not asked to follow their own card. The follow
  pop-up says it is for customer alerts and links owners to Back Office alert setup.
- Tapping an alert only reuses a window of the same app.
- The pop-up alert screen now needs a test alert and "Yes, it slid over the screen" before it stops. "Not now" brings
  it back the next time the app opens. Everyone is asked once more after this deploy.

**Limit:** a website or Home Screen app cannot turn on Floating notifications / Pop on screen itself, open that
settings page, or read whether it is on. Only an Android app can ask for pop-up alerts by default, and Xiaomi phones
can still keep Floating notifications off for it.

**Still true (2.13):** on Android, a phone with the Back Office installed can't also install a customer card from the
same address. Customers are not affected. Fixing it needs a separate address for cards.

**Files:** `public/sw.js`, `src/profile-app/lib/pushNotifications.ts`, `src/lib/push/notificationRouting.ts`,
`src/lib/push/registerOwnerPush.ts`, `src/components/FloatingAlertSetupGate.tsx`,
`src/profile-app/components/NotificationFollowModal.tsx`, and tests.

**Check on a real phone:** Android notification grouping by app, the floating banner, and lock screen alerts.

---

## 2.24 sitemap.xml could not be read by Google — admin #94

**What was wrong:** Search Console reported "xmlParseEntityRef: no name" and 0 discovered pages for
`https://app.vbizme.com/sitemap.xml`. Next.js writes sitemap values into the XML without escaping them. Video entries
include the card's job title ("Meet Ada – Sales & Marketing") and YouTube links contain `&`, so one raw `&` made the
whole file invalid and Google indexed none of the cards.

**What changed:** every URL and text value in the sitemap is XML-escaped (`src/lib/seo/xmlEscape.ts`, used in
`src/app/sitemap.ts`). A test renders through Next's own sitemap writer with `&`, `<` and `>` in names, titles and
links, and checks a real XML parser accepts it (`src/app/sitemap.test.ts`).

**After deploy:** resubmit the sitemap in Search Console. It refreshes at most hourly.

---

## 3. How it works now

- **Two audiences, never mixed.** Owner alerts (contact saves, returning customers, notes, 1-on-1, wishes,
  schedules, test) go only to devices registered from the **back office** by the card's direct owner. Customer alerts
  (card updates, announcements) go only to devices that tapped Allow **on that card**. If an owner also follows a card
  on the same phone, the phone stays registered as the owner's.
- **Delivery.** Web Push with VAPID; every push is sent with `urgency: high`. The service worker always shows a
  notification (falling back to simpler options if a browser rejects the full set), keeps owner alerts on screen until
  dismissed where supported, and vibrates on Android. Each phone gets each alert once.
- **Devices.** Computer and Android: works in the browser after Allow (installing is optional). iPhone/iPad
  (iOS 16.4+): only from the **Backoffice** Home Screen app.
- **Channels.** Push + email for every owner alert, the bell for everything, texts only for the three topics in 2.8,
  each channel switchable by the owner (2.9).

## 4. Owner setup (what to tell clients)

1. Sign in at app.vbizme.com → **Allow notifications** → Allow.
2. iPhone: Safari → Share → **Add to Home Screen** → open **Backoffice - {card name}** → sign in → Allow.
3. Android, if Chrome shows "Possible spam": tap it → **Show notification** → **Always allow**. Never tap Unsubscribe.
4. Settings → Notifications → **Send test alert**, then lock the phone.
5. Phone settings: iPhone Settings → Notifications → Backoffice (Lock Screen, Banners); Android Settings → Apps →
   Chrome → Notifications → app.vbizme.com ("Pop on screen").

## 5. Test checklist after a deploy

- [ ] Test alert reaches a locked iPhone (Home Screen app), an Android phone (Chrome, not installed) and a computer.
- [ ] Save a contact from another phone: exactly **one** owner alert with the saver's name, plus an email.
- [ ] Two different saves in a row: **two** alerts, both with sound (iPhone).
- [ ] 1-on-1 request → owner push + email + text; propose → customer email + text; confirm → owner push + email + text.
- [ ] Switch Text messages off in Settings → Notifications → no owner texts; back on → texts resume.
- [ ] Android: no "Possible spam" after "Always allow".

## 6. Rules for future changes

- Push text: who + which card + one short action. No quoted user text, emails, phones, links or URLs. Use the helpers
  in `pushRecipientCopy.ts` / `savedContactPush.ts`.
- Owner alerts without a stable `eventId` must keep unique tags (see 2.1).
- Never ask for notification permission without a user tap on iOS.
- New owner-alert emails/texts/pushes must go through `exactOwnerNotify` / `notifyProfilePhone` / `sendToProfile` so
  the owner's channel switches apply.
