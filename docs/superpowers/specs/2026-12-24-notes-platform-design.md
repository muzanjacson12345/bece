# BECE Hub Notes Platform — Design

- Date: 2026-12-24
- Status: **Draft for owner approval**
- Repository: `muzanjacson12345/bece`
- Working branch: `test/bug-reporting-centre-preview`
- Scope: Notes redevelopment only; no application code is changed by this document.

## 1. Intent

Rebuild Notes into a dependable, mobile-first BECE learning platform for JHS 1–3. Learners should be able to move from a curriculum strand into a carefully structured lesson, learn through subject-appropriate explanations and interactive activities, check understanding with configurable assessments, track meaningful mastery, and continue learning when connectivity is poor.

The platform must fit into the existing BECE Hub rather than replace it. Existing working app systems are assets and dependencies, not disposable legacy.

## 2. Fixed product decisions

These are taken from the user's completed twelve-round specification and the repository reconnaissance:

- Initial subjects: Mathematics, Integrated Science, ICT, French, Creative Arts, RME, Social Studies, and Career Technology.
- Levels: JHS 1, JHS 2, and JHS 3.
- Ga is excluded from Notes. English is reserved for a later phase.
- Curriculum alignment must use verified NaCCA and BECE source material. Never invent strands, topics, outcomes, facts, or answer keys to fill gaps.
- The learning hierarchy is Subject → Level → Strand → Topic → Subtopic → Lesson → Part → Section → Activity. A lesson may have as many parts and sections as its content requires; no fixed part count.
- Lessons need a dedicated, readable mobile-first reader, adjustable text size, reading progress, bookmarks, annotations, a contents navigator, previous/next navigation, and suitable interactive diagrams.
- Teaching and activity presentation should suit each subject rather than forcing every subject into one generic lesson template.
- Assessments must support the agreed quiz configuration, navigation, review, timing, explanations, results, and history.
- Progress must distinguish opened, in-progress, completed, and mastered; opening a lesson is not mastery.
- Offline access, accessibility, learner feedback, and a learner-hidden content-authoring workflow are first-class requirements.
- The Notes redesign must not absorb or rebuild Essays Workshop.

## 3. Goals

1. Make curriculum navigation predictable and complete at all three JHS levels.
2. Make lessons substantial, accurate, teachable, and easy to resume.
3. Reuse a common rendering and interaction foundation while allowing subject-specific teaching patterns.
4. Reuse compatible existing question data without duplicating IDs or breaking existing quiz features.
5. Keep learning content and learner progress usable offline, with honest download and sync status.
6. Preserve existing authentication, profiles, question banks, achievements, Essays Workshop, bug reports, Screenshot Studio, gems/coins, theme system, and PWA behavior.
7. Make every phase independently testable and reversible.

## 4. Non-goals and anti-goals

- No wholesale rewrite of the application shell, router, authentication, or service worker.
- No redesign of Essays Workshop as part of Notes.
- No deletion, migration, or reset of existing learner records as a shortcut.
- No production Firestore writes, security-rule edits, or production deployment during the initial foundation and UI phases.
- No paid infrastructure or billing-dependent service.
- No fake offline indicator, fake download completion, or claim that cached UI means all lesson content is available offline.
- No hard-coded assumptions that every subject has the same lesson structure or activity types.
- No generated curriculum presented as official NaCCA/BECE content without source verification.
- No learner-facing CMS or authoring controls.

## 5. Approaches considered

### A. Incremental modular redevelopment inside the current app — selected

Keep the current app shell, route handling, global theme, authentication, PWA shell, and compatible learning systems. Introduce a separately namespaced Notes domain in small modules, with content separated from presentation and adapters around reusable existing data.

**Benefits:** lowest regression risk; preserves the existing app and mobile/PWA behavior; allows a dashboard preview early; can ship and test in controlled slices.  
**Costs:** integration boundaries must be carefully designed around the current global-script architecture; some legacy Notes code will need gradual replacement.

### B. Replace the app's frontend architecture

Move the whole app to a new framework/router/state architecture before rebuilding Notes.

**Rejected:** too much unrelated surface area; increases risk to authentication, existing learning systems, bug reporting, and PWA behavior; delays the first Notes preview without solving a Notes-specific problem.

### C. Make Firestore the primary Notes content and progress engine immediately

Store curriculum, lesson packages, progress, annotations, attempts, and downloads directly through the existing Firebase project.

**Rejected for the first implementation:** the current test Pages project is configured against the same Firebase project as the live app. This makes ordinary testing capable of touching real user data. Firestore's local cache is not a substitute for a deliberate content-package download manager: cache eviction is best-effort and does not promise that a complete curriculum package remains available offline. Revisit cloud sync only after an isolated test backend and explicit data ownership/security design exist.

## 6. Architecture

### 6.1 Integration boundary

The existing app shell remains the host. Notes is a bounded subsystem with one public integration surface and a private internal implementation.

- Keep the existing `#/notes` route and current router. Do not add a competing router.
- Keep `#/notes?view=essays` and the Essays Workshop panel behavior intact.
- Keep the existing forced-hash fallback and verify it in regression tests; prior redirect regressions make this a release blocker.
- Notes initialization must be idempotent and must not register duplicate listeners on repeated route entry.
- Notes owns its DOM subtree and state namespace. It must not overwrite broad global names or mutate unrelated screens.
- Match the app's theme tokens and respect light, dark, and auto modes.
- Work with the repository's current script-loading approach. Do not introduce a bundler, framework, or dependency unless reconnaissance proves it is already part of the project and the change is approved.

### 6.2 Proposed module boundaries

Create modules incrementally; this is a target boundary map, not a requirement to scaffold every file in one commit.

```text
js/notes/
  notes-core.js             # lifecycle, public API, dependency checks
  notes-catalog.js          # validated curriculum catalogue
  notes-navigation.js       # subject/level/strand/topic navigation
  notes-dashboard.js        # learner dashboard and resume cards
  notes-subject-view.js     # strand/topic/subtopic views
  notes-reader.js           # reader shell, TOC, navigation, reading position
  notes-content-renderer.js # safe typed content-block rendering
  notes-activities.js       # shared activity contracts and renderers
  notes-assessments.js      # quiz configuration, attempts, results
  notes-progress.js         # progress state and mastery rules
  notes-revision.js         # bookmarks, annotations, revision queue
  notes-search.js           # catalogue and lesson search
  notes-storage.js          # IndexedDB repositories and migrations
  notes-offline.js          # package manifests, downloads, integrity
  notes-accessibility.js    # focus, keyboard, reduced motion helpers
  notes-validation.js       # content and package validation
  content/
    mathematics/
    integrated-science/
    ict/
    french/
    creative-arts/
    rme/
    social-studies/
    career-technology/
```

The public integration surface should expose only the lifecycle operations needed by the current app (initialize, mount/render, route change, teardown if required). Internal modules should receive explicit dependencies rather than silently depending on unrelated window globals. If the current loader requires globals, use one clearly named `BECE.Notes` namespace and document load order.

### 6.3 Data model and stable identity

All content records use stable, human-independent IDs. Display titles may change without changing IDs. Every published record carries a schema version, content version, subject, level, curriculum references, status, and provenance.

Core entities:

- **Subject:** ID, title, icon/accent token, supported levels, ordering.
- **Level:** JHS 1/2/3 ID and display label.
- **Strand:** subject + level + stable strand ID, title, description, curriculum outcome references, ordering.
- **Topic / Subtopic:** parent IDs, outcomes, ordering, prerequisites where verified.
- **Lesson:** title, summary, estimated learning time (clearly labelled estimate), learning objectives, prerequisites, vocabulary, source references, parts, assessment references, publication state.
- **Part / Section:** stable IDs, ordering, section type, typed content, optional activity references.
- **Activity:** stable ID, activity type, prompt, structured payload, answer/evaluation specification, explanation, difficulty, learning objective references, accessibility alternative.
- **Assessment definition:** stable ID, lesson/topic scope, timing policy, navigation policy, question selection policy, scoring policy, feedback policy, and version.
- **Question / question reference:** preserve existing IDs and source ownership; use adapters for compatible question-bank records rather than copying them.
- **Learner progress:** user ID, content ID/version, status, timestamps, completed section IDs, reading position, mastery evidence.
- **Attempt:** assessment ID/version, question IDs, responses, score, timing metadata, review state, and timestamps.
- **Bookmark / annotation:** user ID, target content ID, anchor/section ID, selected text or note, timestamps.
- **Download manifest:** package ID/version, content IDs, asset list, byte estimates when available, checksums, required schema version, and manifest status.

Curriculum hierarchy records and content payloads are separate from learner records. Published content is immutable by version: an update creates a new version so an offline learner's in-progress work can be reconciled rather than silently rewritten.

### 6.4 Content-block contract

The renderer consumes a whitelist of typed blocks, not arbitrary HTML. Initial block families include prose, heading, key point, vocabulary, worked example, steps, formula, table, image/diagram with text alternative, timeline, map, code/output example, callout, source note, and activity reference.

Each block has a stable ID, type, validated payload, optional caption/alt text, and optional curriculum objective reference. Unknown block types fail validation and show a safe fallback; they must not crash the whole lesson. Avoid injecting untrusted content as raw HTML.

Subject-specific pedagogy is composed from these reusable blocks and activity contracts. A maths worked solution, a science investigation, an ICT code trace, a French language practice, and a Social Studies map activity can have distinct structures while sharing navigation, accessibility, persistence, and result handling.

### 6.5 Activities and assessment engine

Activities are reusable learning interactions, not ad-hoc button handlers embedded in lesson markup. The contract separates prompt, learner input, validation/evaluation, feedback, explanation, accessibility support, and persistence.

Support the activity types in the approved product specification, including selected-response, multi-select, true/false, fill-in, short response, calculation, matching, ordering, diagram labelling, prediction/output, error correction, flashcards, map/timeline interactions, and suitable drag/drop or game-like tasks. Each type must have a keyboard/touch-usable alternative; do not make drag/drop the only way to answer.

Assessment configuration is separate from lesson content. Timed/untimed behavior, difficulty, one-at-a-time/all-at-once navigation, next/previous, question navigator, mark-for-review, answered/unanswered indicators, answer changes before submission, submission confirmation, scoring, explanations, topic-level feedback, and history are explicit policies. Reuse existing quiz capabilities through adapters where they meet the contract; do not silently fork the question bank.

### 6.6 Progress and mastery

Progress is event/evidence-based and idempotent. The state model distinguishes:

- **Not started:** no meaningful learner activity.
- **Opened:** lesson entered; not counted as completion.
- **In progress:** learner has engaged with lesson content.
- **Completed:** required lesson completion criteria satisfied.
- **Mastered:** defined learning evidence threshold met; not inferred from opening or a single visit.

Exact completion/mastery thresholds must be explicit, versioned rules. Assessment attempts and activity outcomes provide evidence. Reopening a lesson does not erase completion. Content updates must not silently downgrade or falsely upgrade mastery.

### 6.7 Local persistence and offline packages

Use a dedicated Notes IndexedDB database for structured curriculum packages and learner-local state. Keep the browser Cache API/service worker responsible for application shell and static asset caching. These stores have different jobs and must not be conflated.

- IndexedDB repositories have explicit schema versions and tested migrations.
- Content packages are downloaded from a versioned manifest; verify all required records/assets before marking a package available.
- Downloads show queued/downloading/paused/failed/verified/available/removing states honestly.
- Interrupted downloads can resume or restart safely; partial packages are never advertised as complete.
- Package replacement is staged and atomic from the learner's perspective; retain the last valid package until the replacement passes validation.
- Provide storage usage and removal controls, with clear warnings before deleting learner-created annotations or unsynced progress.
- Keep reading, activity, and assessment behavior useful offline where the package and required assets are available.
- Sync is a separate service and must expose pending/synced/conflict/error states. Never discard local changes silently.
- Firestore SDK cache may help previously fetched cloud documents but is not the authoritative Notes package manager and must not be treated as guaranteed full offline content.

The service worker must retain the existing shell cache strategy and unrelated caches. Any cache version change must be deliberate, tested, and include safe activation behavior.

### 6.8 Cloud sync and data safety

Initial Notes foundations should be local-first. Do not write Notes progress, annotations, attempts, or content to the shared Firebase project while the test app still targets the production project.

Before cloud sync is enabled:
1. Create/verify a genuinely isolated test Firebase project or emulator-backed workflow.
2. Document ownership, retention, deletion, export, and conflict behavior for every learner record.
3. Design least-privilege Firestore rules against the actual schema and test allowed and denied access.
4. Review account lifecycle and anonymous-auth migration behavior.
5. Back up and verify any existing records before any migration.
6. Obtain explicit approval for the exact production data/rule operation.

No credentials, owner secrets, PINs, or private account data belong in this document or source control.

### 6.9 Search, revision, and learner experience

The dashboard should prioritize a clear resume-learning action, level selection/context, subject discovery, recent activity, revision due, saved lessons, and meaningful progress. Do not overwhelm the first screen with admin-like controls or dense analytics.

Subject/level/strand/topic navigation should expose the curriculum structure clearly. Search indexes verified titles, keywords, glossary terms, and lesson content. Revision queues use learner evidence and configurable spacing; learners can review saved lessons, bookmarks, annotations, and missed questions.

The reader prioritizes content width and readability on mobile, with a compact contents navigator, adjustable type size, visible reading progress, bookmark/annotation actions, previous/next, and accessible diagrams. Desktop may use a wider multi-column layout, but mobile is the primary constraint.

### 6.10 Accessibility and quality

- Semantic headings and landmarks; visible focus; keyboard-operable controls.
- Touch targets and layouts tested on narrow Android screens.
- Screen-reader names and state announcements for controls and activities.
- Text alternatives for diagrams, maps, and non-text interactions.
- Respect reduced-motion preferences and theme contrast.
- No color-only correctness or progress indicators.
- Validation catches missing curriculum references, broken IDs, duplicate IDs, invalid answer keys, missing explanations where required, broken assets, unsupported block types, and invalid navigation links.
- Content review checks source alignment, factual accuracy, age-appropriate clarity, worked examples, answer correctness, and BECE relevance.
- Unknown or unverified curriculum claims remain unpublished until verified.

## 7. Routes and compatibility

- Keep `#/notes` as the Notes entry.
- Keep `#/notes?view=essays` behavior for Essays Workshop.
- Internal Notes navigation may use route state/query parameters only through the existing router's supported mechanism.
- Route entry, refresh, back/forward navigation, direct links, and fallback behavior are acceptance-tested.
- Existing Friends/Profile/Overview/shop/duels/bug-report/admin routes remain unchanged.
- Existing question banks and quiz history remain readable and retain their current IDs and formats; any adapter must be additive and covered by compatibility tests.

## 8. Migration and rollout

1. Add architecture and contract tests without touching learner data.
2. Add Notes module boundary and lifecycle behind the existing Notes route.
3. Build dashboard and catalogue views using verified catalogue records.
4. Add reader and typed content renderer.
5. Add activity contracts and adapt compatible existing questions.
6. Add assessment configuration and result integration.
7. Add progress, bookmarks, annotations, and revision.
8. Add offline package manager and accessibility refinements.
9. Populate content strand-by-strand after source verification and review.
10. Run full regression and deploy only to the test Pages project.

No destructive legacy cleanup until the new route is proven and a rollback path exists. Keep old Notes code/data available during migration until compatibility and user data impact are established.

## 9. Testing and release gates

Every phase must include targeted tests and a full relevant regression pass.

- **Foundation:** module lifecycle/idempotence, schema validation, stable IDs, route compatibility.
- **Dashboard/navigation:** all subjects/levels, empty and populated states, search, refresh, back/forward, mobile overflow.
- **Reader:** long lessons, text size, progress, TOC, bookmarks, annotations, previous/next, diagrams and alternatives.
- **Activities:** each supported type, valid/invalid answers, keyboard/touch, persistence and offline.
- **Assessments:** timing, navigation modes, review, submission, scoring, explanations, history and retries.
- **Progress:** opened vs completed vs mastered, repeated visits, version changes, idempotent events.
- **Offline:** fresh install, download, interruption, reload offline, missing assets, update/rollback, storage pressure, removal, reconnect and sync conflict.
- **Accessibility:** keyboard-only, screen reader spot checks, contrast, reduced motion, zoom/text size.
- **Regression:** authentication, profile, achievements, question banks, Essays Workshop, bug reports, Screenshot Studio, gems/coins, theme, PWA install/update, all routes.
- **Responsive:** Android mobile first, desktop second, tablet third; verify multiple viewport widths and real device behavior where available.

Release to the test Pages project only after automated checks and manual acceptance pass. Never publish this work to the production Pages project from this plan.

## 10. Phase approval gates

1. **Architecture approval (this document):** approve boundaries, data model, storage/sync safety, and migration approach.
2. **Dashboard preview:** approve the first real Notes screen before expanding the reader.
3. **Reader preview:** approve reading layout and navigation.
4. **Activity/assessment preview:** approve interaction and quiz experience.
5. **Progress/revision preview:** approve progress meanings and learner tools.
6. **Offline manager preview:** approve download and storage behavior.
7. **Content approvals:** review each strand and its source evidence before publication.
8. **Release candidate:** approve regression evidence before test deployment.

## 11. Decisions left to implementation

The implementation may choose internal function names, exact IndexedDB object-store layout, visual spacing, animation details, and small interaction defaults as long as they preserve this design and existing app conventions. It must document these calls and test them. Any change that affects user data, security rules, route contracts, existing systems, or the product behavior above returns for approval.

## 12. Evidence and current-state notes

This design is based on the repository reconnaissance performed on 2026-12-24:

- Existing Notes route is `#/notes`; Essays Workshop uses `#/notes?view=essays` and shares the screen without being the same feature.
- Existing Notes data collections for all eight initial subjects were found empty at audit time. This does not imply question banks are empty.
- Existing Notes renderer already understands several content forms (theory, flow blocks, diagrams, widgets, key points, examples, tables, quick checks, tips, and related elements), but the current structure is flatter than the target curriculum hierarchy.
- Existing quiz/question-bank behavior contains useful capabilities and must be preserved/adapted rather than replaced blindly.
- Existing service worker is `bece-v178`; its shell cache strategy must be protected.
- The test Pages project currently uses the same Firebase project as the live app. This is the principal reason the initial Notes data path is local-first.
- Existing responsive CI checks routes and layouts but do not constitute full Notes workflow coverage; dedicated Notes tests are required.

## 13. External technical reference

Firebase JavaScript SDK documentation was checked through Context7 for current Firestore web offline-cache guidance. The SDK provides an IndexedDB-backed persistent cache with configurable tab management, but cache cleanup is best-effort and its cache is not a guarantee that an entire curriculum package remains available offline. This supports keeping a separate, versioned Notes package/download layer rather than relying on Firestore cache alone.
