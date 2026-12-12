# BECE Hub Bug Reporting Centre v2 — Technical Plan

**Status:** active implementation and migration design  
**Working branch:** `feature/bug-reporting-centre-upgrade-2026-12-08`  
**Base:** `feature/bug-report-ai-review-and-studio-editor-2026-12-08`  
**Production branch:** `main` (not modified by this plan)

This document records the agreed product decisions, the inspected code baseline, the proposed data model, privacy rules, storage constraints, migration approach, and release gates. It is not a production schema migration and does not authorize deployment.

## 1. Locked product decisions

- Reporting centre layout: **hybrid** (summary/dashboard plus searchable report list).
- Report details: quick preview plus a full details view.
- Report visibility: users choose private or public. **Visibility cannot be changed after publication.**
- GitHub private-report strategy: **Option B** — private reports remain in Firebase; only public reports are synchronised to the public GitHub repository.
- Existing public reports: retain their public history and lock visibility. Do not imply that closing or removing a GitHub link makes previously published content private.
- Existing unlinked reports: migrate as private until deliberately published.
- Screenshot Studio entry: both capture-first and editor-first.
- Screenshot limit: **15 per report**.
- Project library: private by default; owners can deliberately share projects. Project sharing supports both direct collaborator access and revocable share links.
- Screenshot Studio: Simple mode by default and Advanced mode available; dark editing workspace; responsive controls; automatic drafts plus manual saves.
- Report conversation: public replies/comments are separate from private internal staff notes.
- Assignment: Owner only; assignment targets are authorised Admins and selected team members.
- Reopening: reporter may request reopening; Owner/Admin approves.
- Notifications: in-app notifications, including assignment and resolution.
- Preserve offline use, existing report history, screenshot access, GitHub issue links, the current Gems/Coins systems, and unrelated app functionality.

## 2. Existing implementation to preserve

The production baseline on `main` already has report submission and personal report tracking, an Owner/Admin report queue, legacy statuses, staff replies, one screenshot attachment per report, a floating in-app capture bubble, screenshot annotation and privacy covers, private Firestore attachment access, CSV export, and GitHub issue synchronisation with duplicate protection. This draft expands the report workflow and raises the attachment limit to 15.

The newer Screenshot Studio branch adds a stronger editor, annotation layers, blur/pixelate tools, crop, more responsive styling, and an Owner-controlled temporary screenshot preview. Use that work as the starting point; do not rebuild it from scratch.

The current draft now includes Simple and Advanced modes, object selection and property editing, protected privacy masks, move/resize/rotate, image adjustments, PNG/JPEG export, copy-image support, a local IndexedDB project library, automatic draft recovery, named local versions, editable `.beceproject` import/export, built-in and Owner-managed templates, before/after comparison, and a mobile tool dock. Private opt-in cloud backup, direct collaborators and revocable share links are also implemented with Firestore authorization. Still future work is limited to named cloud versions, richer cloud conflict resolution, grouping/alignment, path-point editing and richer object manipulation.

## 3. Privacy and publication model

### 3.1 Report lifecycle

A report is private by default until a user explicitly publishes it.

Proposed publication states:

- `private`: stored in Firestore; never create a GitHub issue.
- `publishing`: user confirmed publication; backend is performing an idempotent GitHub publication.
- `public`: public in BECE Hub and linked to a public GitHub issue; visibility is locked.
- `sync_pending`: the report is public in BECE Hub, but its GitHub issue synchronisation needs a retry. The public projection remains available while the private source record stays staff/reporter-only.

The public transition must be a trusted backend action. The client must not be able to set `visibilityLocked`, `publishedAt`, or GitHub linkage fields directly.

Public discovery must use a separate Worker-written `publicBugReports/{reportId}` projection. That document contains only the fields explicitly approved for public display (title, description, category, priority, app section, status and public dates). It must not contain the reporter UID/name, device/browser details, assignment data, private notes, attachment references or private screenshot payloads. The source `bugReports/{reportId}` stays readable only by its reporter and authorised staff/assignees. Public comments live below the projection and omit account UID/profile-name fields.

A public selection at submission time still requires a clear final publication confirmation. A private report may be deliberately published later. After the publication succeeds, visibility is immutable. Do not offer a public-to-private switch.

### 3.2 GitHub rules

- Never create a GitHub issue for a private report.
- Never sync private internal notes or private comments.
- Do not include Firebase UID, account ID, private display information, or raw private attachment data in public issues.
- For a public report, publish only the fields that the user has reviewed and agreed to make public.
- Make GitHub issue creation idempotent using the immutable report marker already present in the Worker.
- Keep the GitHub issue body minimal and safe. The public description is published only to the separate BECE Hub public projection after the author confirms publication; the GitHub issue is a minimal tracking reference and does not copy the private report, staff notes or screenshot data.
- Persist sync state and allow automatic retry plus manual retry.
- Existing issues that are already public stay linked. Never claim that deleting a link or revoking an image invalidates copies, notifications, caches, or screenshots people may already have made.

### 3.3 Screenshot publication

Private screenshots remain accessible only to the reporter and authorised staff.

For a public GitHub issue, screenshot sharing is a separate consent action. Use the privacy-reviewed/annotated copy, never the unredacted source by default. Keep the existing signed 24-hour preview mechanism as an optional, explicit share path, but require the report to be public before enabling it. Make expiry and revocation visible. The image endpoint must confirm its signature, nonce, expiry, and current Firestore share state.

Do not invent an undocumented GitHub image-upload API. If permanent image embedding is later required, select a documented storage/publishing mechanism and disclose its access lifetime.

## 4. Proposed Firestore data model

### 4.1 `bugReports/{reportId}`

Keep the parent report document small. Proposed fields:

- Identity and content: `uid`, `name` (staff display only), `title`, `cat`, `text`, `screen`, `route`.
- Diagnostics: `device`, `browserFamily`, `osFamily`, `appVersion`, `viewportWidth`, `viewportHeight`, `devicePixelRatio`.
- Triage: `priority` (`low | medium | high | critical`), `status`, `tags`, `duplicateOf` (optional suggestion/link).
- Visibility: `visibility` (`private | public`), `publicationState`, `visibilityLocked`, `publishedAt`.
- Assignment: `assignedToUid`, `assignedByUid`, `assignedAt`.
- Attachments: `attachmentCount`, `hasScreenshot`.
- GitHub: `githubIssueNumber`, `githubIssueUrl`, `githubSyncedAt`, `githubSyncState`, `githubSyncAttempts`, `githubSyncLastError`, `githubSyncNextAttemptAt`.
- Reopening: `reopenRequest` with requester, reason, request time and review outcome.
- Dates: `at`, `updatedAt`, `resolvedAt`, `closedAt`.

Use strict allowed-field validation and field-specific types/length limits. Never permit the client to update privileged fields such as assignment, publication state, GitHub linkage, audit metadata or aggregate counters.

### 4.2 Status workflow

Use these canonical statuses:

- `received` — New report awaiting review.
- `reviewing` — Under review by the team.
- `confirmed` — The team verified that the report describes a real issue.
- `planned` — Accepted and scheduled for work.
- `in_progress` — Someone is actively working on it.
- `blocked` — Work is paused by a dependency or another blocker.
- `waiting_for_reporter` — The team needs more information from the reporter.
- `ready_for_testing` — A proposed fix is ready to be checked.
- `resolved` — The team believes the issue is fixed.
- `closed` — The workflow is complete.
- `duplicate` — A final outcome linked to the original report through `duplicateOf`.
- `wont_fix` — A final outcome that records a short staff reason in `statusReason`.
- `reopened` — Entered only after an Owner/Admin approves a reporter's reopening request.

The normal progression is:

`received → reviewing → confirmed → planned → in_progress → ready_for_testing → resolved → closed`

Staff may move a report to `blocked` or `waiting_for_reporter` when appropriate. When the blocker is removed or the reporter supplies information, the report can return to the relevant active stage. `duplicate` and `wont_fix` are explicit final outcomes. A reporter may request reopening of any final outcome; only an Owner/Admin can approve it.

Legacy mapping:

- `open` → `received`
- `accepted` → `confirmed`
- `fixing` → `in_progress`
- `testing` → `ready_for_testing`
- `done` → `resolved`
- `wontfix` → `wont_fix`

Keep legacy values readable until migration is verified. New client actions must write only canonical values. GitHub issues stay open for active states and close for `resolved`, `closed`, `duplicate` and `wont_fix`.

### 4.3 Screenshot attachments

Use one document per screenshot:

`bugReports/{reportId}/attachments/{attachmentId}`

Proposed metadata fields:

- `attachmentId`, `caption`, `mimeType`, `width`, `height`, `createdAt`.
- `originalData`: privacy-safe source copy with privacy masks baked in.
- `annotatedData`: marked-up copy with privacy masks baked in.
- `redactedOriginal`, `privacyReviewed`, `publicShareState`, `uploadState`.

The report limit is 15 attachments. The client writes each new attachment and the matching parent `attachmentCount + 1` / `lastAttachmentId` update in a single Firestore transaction. Security rules require the attachment document and parent counter to change atomically, reject a 16th attachment, validate both JPEG payloads and cap each encoded image field at 320,000 characters. Attachment deletion is Owner-only while the report still has screenshots; do not rely only on a client-side counter. Use sequential uploads with visible progress and retry behaviour.

### 4.4 Public comments, internal notes and activity

Keep separate collections/subcollections so private information cannot accidentally appear in public report queries:

- `publicBugReports/{reportId}`: Worker-written, sanitised projection for public discovery; never include reporter identity or private operational metadata.
- `publicBugReports/{reportId}/comments/{commentId}`: public replies and threaded replies; store only text, parent comment ID and timestamp (no account UID or profile name).
- `bugReports/{reportId}/comments/{commentId}`: retain legacy/private discussion records for reporter and staff access only; do not expose this collection publicly.
- `bugReports/{reportId}/internalNotes/{noteId}`: staff-only notes, readable only by Owner/Admin.
- `bugReports/{reportId}/activity/{eventId}`: append-only status, assignment, publication, attachment and moderation events; keep raw audit metadata staff/private. A separate safe activity projection can be added later if the public timeline needs it.

Do not store internal notes inside the public report document or reuse the single legacy reply field as the new discussion system. Preserve the legacy reply for history during migration.

### 4.5 Notifications

Use the private per-user inbox at `bugNotifications/{uid}/items/{notificationId}`. Store only a bounded, safe payload: event type, report ID and title, short preview text, canonical status, actor, creation timestamp, and read state. The recipient can read their own inbox, mark one or all items as read, and delete their own notifications; only authorised staff can create them. Notification text must never contain a private report description, screenshot data, internal notes, device metadata, or another user's personal details.

The in-app **Report updates** inbox is opened from Bug Reports, not shown during normal studying. Keep it separate from the existing general Admin-message popup. Generate durable notifications for status changes (including resolution, blocked and waiting-for-reporter states), staff replies in public or private report discussions, assignment, and reopen approval/decline. Retain recent history instead of overwriting the user's previous notification whenever a new update arrives.

## 5. Screenshot storage within the no-billing constraint

The connected account currently has R2 disabled. The project must not silently enable a paid service. Firebase documentation now says Cloud Storage for Firebase requires the Blaze plan; that is not a suitable assumption for this project.

For the first version, keep the existing no-new-service Firestore approach but make it bounded:

- Store each attachment in its own Firestore document rather than expanding one document.
- Keep both image fields individually compressed and strictly size-limited.
- Keep the combined document well below Firestore's 1 MiB document limit.
- Exempt large image string fields from indexing; only metadata should be queryable.
- Enforce a per-attachment size budget, a 15-image report limit, and a configurable overall attachment budget.
- Show a clear error before upload when an image cannot be compressed within budget.
- Avoid downloading every image when opening a report list; fetch metadata first and load images only when a user opens the screenshot viewer.
- Measure existing Firestore usage before enabling the 15-image feature. Firestore's published free quota is shared with the rest of the project, so the reporting system cannot assume the entire quota is available.

Treat Firestore image documents as a bounded first-release compromise, not an unlimited media store. Keep a storage adapter boundary so a documented object-storage service can be adopted later if billing becomes available and is explicitly approved.

## 6. Screenshot Studio and project library

### 6.1 Editor modes

- Simple mode is implemented as the default and exposes common annotation and privacy tools.
- Advanced mode is implemented and reveals the remaining current tools (line, Spotlight, pixelation, eraser and crop). Spotlight dims the area outside an elliptical focus aperture and is stored as an editable annotation layer. The mode choice is remembered locally on the device.
- **Implemented in this draft:** select layers from the layer list and edit a selected drawing object's colour and stroke width, or a text object's content and font size. Privacy-mask styles stay locked in the inspector.
- **Implemented in this draft:** Move mode hit-tests visible annotation layers on the canvas, selects the topmost mark, and supports dragging normal annotation/text layers to new positions. Empty canvas remains available for pan and privacy masks cannot be dragged.
- **Implemented in this draft:** selected layers display a dashed, editor-only outline on a separate canvas. Normal annotations use a cyan outline; protected privacy masks use an amber outline and expose a locked state. The overlay is excluded from export composition.
- **Implemented in this draft:** touch-friendly corner resize handles and a rotation handle for selected non-privacy annotation/text layers. Resizing scales layer geometry (and text size where applicable); rotation is stored per layer and rendered around its selection centre. Privacy masks and crop frames expose no transform handles and remain protected.
- Still future work: grouping/alignment, path-point editing, and richer object manipulation.
- Privacy effects (blur, pixelate and cover) remain protected and are baked into every saved/public derivative.
- **Implemented in this draft:** Spotlight, 90-degree rotation, horizontal and vertical flips, brightness/contrast/saturation adjustments, and aspect-locked output resizing. Drawing coordinates follow the transformed artboard, and the same edits are baked into both the privacy-safe original and annotated export.
- **Implemented in this draft:** choose PNG or JPEG for downloads, copy the edited image as PNG where the browser Clipboard API supports it, and preserve older annotation layers instead of silently dropping them at an arbitrary 80-layer cutoff.
- **Implemented in this draft:** a private local project library backed by IndexedDB, with debounced automatic drafts, reopen/recovery, named manual versions, and separate drafts when editing a saved version.
- **Implemented in this draft:** import and export of editable `.beceproject` files containing the source image, editable annotation layers, image transformations/filters, tool settings, and export settings. Exported files omit the local player UID.
- **Implemented in this draft:** three built-in annotation templates work offline. The active Owner can publish, unpublish, and delete shared annotation templates. Published templates are available to signed-in players and contain only validated normalized vector/text layers—never screenshots, source images, privacy masks, or the Owner UID.
- **Verified in the browser audit:** all three built-in templates apply additively; normal players do not see Owner publishing controls; an isolated Owner-role fixture can publish a template through a mock Firestore client, and the saved record contains only the allowed template fields. This verifies the client publishing flow without creating or modifying a live player account. Firestore rules separately enforce Owner-only writes and published-only reads for players.
- **Implemented in this draft:** private Screenshot Studio cloud backup and restore. Cloud backup is deliberately opt-in; once enabled, local edits sync after a 12-second debounce while the device copy continues to work offline. Image data is stored in 180,000-character chunks (up to 24 chunks per image), with a 4 MiB combined image-data limit and a 450,000-character editable-state limit. Cloud project images are content-hash checked before restore. Projects are private by default; accepted direct collaborators and accepted, unexpired share-link members receive only their granted view/edit access. Share-link secrets are SHA-256 hashed before storage.
- **Firestore Emulator coverage:** tests cover owner-only private cloud project metadata, asset chunks and drafts; rejection of public cloud project records and oversized chunks/drafts; direct invite acceptance and view/edit roles; and share-link token validity, acceptance, view/edit role limits, expiry, revocation and banned-collaborator denial. The suite also verifies Admin profile editing is limited to ordinary players and cannot alter service-managed fields. Re-run the complete emulator suite after every rules change.
- **Implemented in this draft:** direct collaborator invitations with view/edit permission; each invite must be accepted and the project owner can change or revoke access. Revocable share links are also implemented in this draft: view/edit permission, 1/7/30-day expiry, signed-in acceptance, project-owner revocation, and Firestore checks on project, asset, chunk and draft reads/writes. Each link uses a 256-bit random secret in its URL; Firestore stores only its SHA-256 hash. Passcodes and approval queues are not part of this release. Remaining project-library work includes named cloud versions and a richer multi-device conflict-resolution screen; grouping/alignment and path-point editing remain future editor improvements.
- Keep privacy masks baked into exported and copied image output; a format change must not bypass the privacy-safe composition path.
- **Implemented in this draft:** both a draggable before/after slider and a side-by-side comparison view in the screenshot viewer. Both reuse the stored privacy-safe original and annotated image pair and share the existing pan/zoom controls.
- Keep a dark editing workspace independent of the app's light/dark theme.

### 6.2 Responsive interaction

- Desktop: central canvas with collapsible/resizable side panels.
- Mobile: bottom toolbar with expandable tool groups; the canvas must retain useful space and remain touch-friendly.
- Preserve pointer, touch, pinch, zoom, pan and accessible keyboard interactions.
- The capture bubble remains available while navigating within BECE Hub. Browser chrome, other tabs, other apps and the entire device screen are outside the ordinary in-page capture capability; explain the supported capture boundary in the UI.
- Show a capture preview before editing.
- Closing capture or the editor must preserve an automatic draft rather than silently discard work.

### 6.3 Project library and sharing

- **Implemented locally in this draft:** the Projects library stores editable project records in browser IndexedDB, separated by the current Firebase player UID (or a guest-device partition if no player identity is available). Local records remain available offline.
- **Implemented in this draft:** an owner-private cloud backup can be enabled deliberately from the project library. After an owner or collaborator has access, accepted shared projects also appear in that player's cloud project list according to their server-enforced role. Cloud images are split into bounded Firestore chunk documents and stored separately from project/draft metadata; source and optional privacy-safe source are content-hash checked on restore. Cloud data is limited to 4 MiB combined image data and 450,000 characters of editable state per project. Cloud drafts auto-sync after a 12-second idle debounce; stale edits are rejected rather than silently overwriting a newer draft.
- **Implemented locally in this draft:** a narrow live staff-context bridge exposes the current database handle, UID and Owner-role flag to Screenshot Studio. It controls which Owner template controls are shown; Firestore security rules remain authoritative for every shared-template write.
- **Implemented locally in this draft:** each project has a stable project ID, separate storage-record IDs, schema version, manual version number, and a revision token for writes. Updates check the revision loaded by the editor; a stale tab is blocked from overwriting a newer record. The editor keeps conflicted edits open and supports saving them as a separate version.
- **Verified in the browser audit:** project draft autosave/reopen, preservation of an earlier manual version while editing creates a separate draft, portable `.beceproject` export/import, separate library views for different player UIDs on the same device, and simulated second-tab conflict recovery. The newer revision remains unchanged while the stale editor saves a fork.
- **Verified in the browser audit:** protected cover masks remain locked editable layers after project reopen; rotation and brightness/contrast adjustments restore, and the privacy-safe original keeps the mask applied after the reopened project is used for a screenshot attachment.
- The library can reopen and delete local projects. Portable project files contain the source image and editable content; they must be treated as private and only shared deliberately.
- **Implemented in this draft:** direct collaborator access and revocable share links. Cloud projects remain private by default; only the owner can create or revoke a link. A recipient must be signed in and explicitly accept before membership becomes active. Link recipients receive either view or edit access for a maximum of 30 days. Firestore checks link status and expiry for project, asset, chunk and draft access, so revocation and expiry remove access server-side. Owner templates remain a separate annotation-only shared resource.

Current private cloud storage model:

- `screenshotProjects/{projectId}`: owner UID, project name, schema version, private visibility, sync state, revision, image-asset references and timestamps.
- `screenshotProjects/{projectId}/assets/{assetId}`: immutable MIME, byte/character count, chunk count and SHA-256 metadata.
- `screenshotProjects/{projectId}/assets/{assetId}/chunks/{chunkId}`: bounded image-data chunks (maximum 180,000 characters each).
- `screenshotProjects/{projectId}/drafts/current`: the latest editable project state without embedded image bytes (maximum 450,000 characters).

The image data is separate from project metadata so each Firestore document stays below the document-size limit. Owners, accepted direct collaborators and accepted link recipients are authorised by per-project Firestore rules; direct collaborator records and hashed share-link records are stored in separate subcollections.

The implemented sharing model supports both:

1. Direct collaborator invitations: `screenshotProjects/{projectId}/collaborators/{uid}` stores accepted membership role/status. Pending invitations do not grant access.
2. Revocable share links: `screenshotProjects/{projectId}/shareLinks/{tokenHash}` stores the Owner, project, role, active flag and expiry. New links place the random secret in a URL fragment (not a query string), so it is not sent in the initial page request or ordinary referrer headers; only its SHA-256 hash is stored in Firestore. Older query-string links remain accepted for compatibility. Links require sign-in and explicit acceptance; Owner revocation and expiry are enforced by Firestore. Passcodes and approval queues are outside the first release.

Share tokens must never be stored in plaintext in Firestore. Revoke a link by setting its active state to false; rules must re-check active state and expiry for every subsequent project, asset, chunk and draft access. The project owner retains control. Firestore rules remain the authority; hiding UI controls is not security.

### 6.4 Drafts

- Device draft: IndexedDB, supporting offline recovery.
- Cloud draft: private Firestore project document plus separate image assets and a single `drafts/current` record. The owner always has access; active direct collaborators or accepted link recipients can access within their granted role.
- Automatic cloud save is enabled only after deliberate opt-in and is debounced by 12 seconds. Local IndexedDB drafts continue offline.
- Manual named versions are currently stored locally; named cloud versions remain future work.
- Cloud revision checks reject stale device/tab updates. A guided conflict-resolution screen and merge/fork flow for cloud conflicts remain future work; never silently overwrite a newer cloud copy.

## 7. Reporting dashboard and workflow UI

The hybrid layout should contain:

- Summary metrics and trends.
- Search over title, description, reporter, device, screen, tags and report ID.
- Filters for status, priority, visibility, category, assignment, attachment presence and dates.
- Sorting by newest, oldest, priority and last activity.
- Report cards with quick preview and a full details page.
- Activity timeline.
- Public comment thread and separate internal notes.
- Owner-only assignment controls.
- Bulk actions for safe triage tasks. The current draft supports status changes for up to 30 selected reports, with per-report activity entries, reporter notifications, terminal-state protection and GitHub status sync attempts.
- Duplicate suggestions based on shared title/description terms and category. Suggestions are advisory only; staff must verify and enter the original report ID, and reports are never automatically deleted or merged.
- Statistics/charts for status, category, priority and resolution time.

Use separate queries for public reports, the signed-in user's own reports, and the staff queue. Firestore rules are not query filters: every query must include constraints that prove its result set is readable.

### 7.1 Admin and Owner account-management tools

- Admins and the Owner can use a guided profile editor backed by a fresh server read. It edits a bounded whitelist of profile, progress, achievement, inventory and recent-activity fields; it validates numeric ranges, date strings, JSON shape and size, and leaves unknown fields untouched.
- The advanced full-record JSON editor is Owner-only. Its UI is hidden from Admins and its action handler checks Owner access again.
- Owner backup export is versioned and includes only supported fields. A separate bag-only backup keeps profile/progress fields out of that file.
- Restore affects existing player records only. It validates the format and allowed fields, skips unknown IDs and other Owner accounts, rejects invalid or duplicate records, and requires the Owner to type `RESTORE` before applying the batch.
- Bag-only restore changes only whitelisted owned/equipped item and consumable fields; it cannot change profile, study progress, account access or another Owner's data.
- Source guardrails verify the Admin/Owner permission boundary, safe restore validation and Owner-only backup operations. These are client/source checks; real-account role testing remains a release gate.


## 8. Migration plan

Migrations must be additive and restartable.

1. Take a verified backup/export of current bug report documents and attachment references before changing their structure.
2. Create and test the new rules and indexes on a non-production project or emulator.
3. For each existing report:
   - If a valid public GitHub issue link exists and the record has no explicit private request, preserve its public history and mark it public/visibility-locked.
   - If the record explicitly requests private visibility, keep it private even if a stale legacy GitHub link is present; do not publish a public projection for it.
   - If no public issue exists and no deliberate publication has completed, keep the report private and unpublished.
   - Map the legacy status using the mapping above.
   - Retain old fields and old reply text as legacy history.
4. For each existing `attachments/screenshot` document, expose it through a compatibility reader and migrate it to a new attachment ID only after verifying that the new copy can be read. Do not delete the old document during the first migration pass.
5. Verify attachment counts, hashes/byte lengths, original/annotated preview rendering and reporter/staff access.
6. Remove compatibility code only after all migrated records pass verification and a rollback window has elapsed.

The migration must not run automatically on ordinary app startup. The current draft includes an Owner-only, paginated read-only preview that reports the number of public reports that would create GitHub issues, legacy linked records to preserve, explicit private reports to skip, malformed records, and a continuation token. It returns before any Firestore write or GitHub issue creation. The app requires the Owner to review the counts and type `MIGRATE` before running the write-enabled operation. A real-data preview, retry/rollback review and post-migration comparison remain release gates.

## 9. Security and acceptance tests

Required tests before release:

- Private reports never create GitHub issues.
- A non-owner cannot publish another user's report.
- A private report cannot be made public via direct Firestore writes.
- Published visibility cannot be changed.
- Private comments and internal notes never appear in public queries or GitHub issues.
- Only the Owner can assign reports; assigned targets must be authorised team members.
- Users cannot add a 16th screenshot, forge the attachment count or overwrite another user's attachment.
- Attachment reads obey reporter/staff/public-share rules.
- Public image sharing is impossible for private reports and requires explicit confirmation.
- Expired/revoked image links return no image.
- Retrying GitHub sync never creates duplicate issues.
- Report and project drafts remain private and recover offline.
- Project view/edit permissions are enforced server-side and can be revoked.
- Existing report IDs, screenshots and GitHub links survive migration.
- Phone, tablet and desktop tests cover report creation, editor draw, pinch/zoom, layers, saving, restore and comparison.

## 10. Implementation sequence and release gates

1. Reproduce and fix the existing 1024px editor drawing regression; add a focused test so it cannot recur.
2. Build schema/rules/index tests and the report visibility state machine.
3. Add trusted report publication, assignment, comment, internal-note, activity and attachment endpoints.
4. Add the 15-attachment Firestore document model, size/quota checks and compatibility migration.
5. Upgrade report UI and the hybrid Owner/Admin dashboard.
6. Complete Screenshot Studio modes, tools, editing, export, comparison and mobile toolbar.
7. Add local/cloud drafts and the personal project library with both sharing methods.
8. Add notification handling and durable GitHub retry processing.
9. Complete real-account acceptance/revocation smoke tests for direct invitations and share links; re-run Firestore authorization and responsive browser tests against the final draft.
10. Run migration dry runs, real-account mobile/desktop smoke tests, privacy tests and complete responsive audit.
11. Only after all release gates pass, prepare a reviewed pull request. Do not merge or deploy as part of this planning document.

## 11. Explicit non-goals for the first release

- Do not make private reports public by default.
- Do not create GitHub issues for private reports.
- Do not upload an unredacted screenshot to GitHub automatically.
- Do not add a paid storage product or billing subscription without explicit approval.
- Do not rewrite the full app module or Worker.
- Do not delete existing report data or old screenshot attachment documents during initial migration.
- Do not claim that a temporary public link removes copies already viewed or downloaded.
