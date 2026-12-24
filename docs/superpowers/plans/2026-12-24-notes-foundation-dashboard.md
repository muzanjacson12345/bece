# BECE Hub Notes Foundation and Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish a safe, testable Notes subsystem inside the existing BECE Hub shell and deliver the first real mobile-first Notes dashboard preview without changing learner data or disrupting existing app routes.

**Architecture:** Use the approved incremental-modular design. Keep the current router, global app shell, theme engine, authentication, service worker, and Essays Workshop. Add a narrowly scoped Notes namespace, validated curriculum catalogue contract, local-only state boundary, and dashboard UI; leave lesson reader, activities, assessments, sync, and curriculum authoring to separate plans after the dashboard gate.

**Tech Stack:** Existing vanilla JavaScript and CSS, existing HTML/script-loading approach, browser DOM APIs, Node.js built-in test runner where compatible with repository CI, and the existing GitHub Actions/Playwright setup. No new runtime dependency is introduced in this milestone.

**Spec:** `docs/superpowers/specs/2026-12-24-notes-platform-design.md`

## Global Constraints

- Repository: `muzanjacson12345/bece`; work only on `test/bug-reporting-centre-preview`.
- Never edit or publish `main`, production GitHub Pages, or production Cloudflare Pages.
- Preserve `#/notes`, `#/notes?view=essays`, and the existing forced-hash fallback behavior.
- Preserve Essays Workshop as a separate experience; do not rebuild or migrate it.
- Preserve authentication, profiles, achievements, question banks, quiz history, bug reports, Screenshot Studio, gems/coins, theme system, and PWA behavior.
- Initial Notes subjects are Mathematics, Integrated Science, ICT, French, Creative Arts, RME, Social Studies, and Career Technology; levels are JHS 1, JHS 2, and JHS 3.
- Exclude Ga from Notes; English is reserved for a later phase.
- Treat the current eight subject Notes collections as empty until verified source-backed content is added; do not fabricate curriculum or sample lessons that look official.
- Do not write Notes data to the shared production Firebase project in this milestone.
- Do not change Firestore rules, Firebase configuration, service-worker cache strategy, or production data.
- Do not delete or repurpose existing Notes/question-bank records or legacy code in this milestone.
- Follow test-first development for behavior changes: write the test, observe the expected failure, implement the smallest change, then rerun focused and regression tests.
- Dashboard preview must be mobile-first and honor existing light, dark, and auto themes.

## Review Focus

1. Direct-load or refresh at `#/notes` must not redirect to the wrong route or strand the learner on a blank screen — pin with route-entry and refresh regression checks.
2. Opening Essays Workshop from Notes and returning must preserve its existing route and behavior — pin with route compatibility checks.
3. Empty catalogue data must render a deliberate empty state, not fake completion, broken cards, or invented curriculum — pin with empty-state tests.
4. Re-entering Notes repeatedly must not duplicate event handlers or UI — pin with lifecycle idempotence tests.
5. Narrow Android viewport, text zoom, long subject names, and dark theme must not cause horizontal overflow or unreadable controls — pin with responsive checks and a manual device acceptance pass.

---

## Scope and phase boundary

This is the first implementation plan, not the entire multi-month Notes roadmap. It includes:

- Foundation: namespace, lifecycle contract, schema validation, catalogue boundary, safe local state boundary, and test harness.
- Dashboard: responsive dashboard, subject/level discovery, empty states, resume/recent sections that remain hidden or clearly empty until real learner data exists, and integration with the existing Notes route.

It does **not** implement the full reader, lesson content, activity engine, assessment engine, mastery algorithm, cloud sync, download manager, CMS, or curriculum authoring. Those are separate independently reviewable plans. The dashboard approval gate happens before the reader work expands.

## Repository integration map

Existing integration points verified during reconnaissance:

- `index.html`: app shell, script loading, theme assets, Notes route container/markup, and route entry points.
- `css/app.css`: global design tokens and responsive application styling.
- `css/motion.css`: shared motion and reduced-motion conventions.
- `js/07-app-core.js`: existing app helpers and Notes/route behavior; modify only the narrow integration points confirmed during implementation.
- `js/03-revision-notes.js`: legacy Notes data file; do not delete or repurpose in this milestone.
- `sw.js`: existing app-shell/offline behavior; do not modify in this milestone.
- Existing GitHub Actions workflows and responsive Playwright audit: extend only after reading their actual configuration and matching their existing conventions.

New files for this milestone:

- `js/notes/notes-core.js`: one public namespace and lifecycle entry point.
- `js/notes/notes-catalog.js`: catalogue schema validation and read-only catalogue access.
- `js/notes/notes-dashboard.js`: dashboard rendering and dashboard-only interactions.
- `js/notes/notes-state.js`: versioned, namespaced local state boundary for dashboard preferences only; no account sync.
- `css/notes.css`: Notes-scoped responsive styles.
- `tests/notes/notes-catalog.test.js`: catalogue schema and validation tests.
- `tests/notes/notes-core.test.js`: lifecycle and namespace tests.
- `tests/notes/notes-dashboard.test.js`: dashboard empty-state and rendering contract tests.
- `tests/notes/fixtures/catalogue-empty.js`: explicitly empty catalogue fixture; must not imply official curriculum data.
- `docs/superpowers/plans/2026-12-24-notes-reader-and-content-renderer.md`: created only after dashboard approval.
- `docs/superpowers/plans/2026-12-24-notes-activities-and-assessments.md`: created after reader contracts are stable.
- `docs/superpowers/plans/2026-12-24-notes-progress-and-revision.md`: created after assessment/progress contracts are stable.
- `docs/superpowers/plans/2026-12-24-notes-offline-and-sync.md`: created after local content/package contracts and isolated backend strategy are approved.

The exact current Notes mount/container and script order must be re-confirmed from the current branch before editing. Do not assume an element ID or script order based on an old screenshot or prior branch.

## Interfaces

### Public Notes lifecycle

The app shell will call one public API:

- `BECE.Notes.init(options)`: validates dependencies and initializes once; safe to call repeatedly.
- `BECE.Notes.mount(root, routeState)`: renders the Notes dashboard or delegates to the selected Notes view inside the supplied root.
- `BECE.Notes.onRouteChange(routeState)`: updates Notes view without registering duplicate global listeners.
- `BECE.Notes.destroy()`: removes Notes-owned listeners and transient state when the host route leaves Notes, if the existing app lifecycle requires teardown.

The API must not assume that `window.App` or the global router can be replaced. It should receive the specific host callbacks/options it needs.

### Catalogue contract

The first catalogue contract is deliberately minimal and versioned:

- Catalogue: `{ schemaVersion: 1, catalogueVersion: string, subjects: Subject[] }`
- Subject: `{ id, title, shortTitle, icon, levels: Level[] }`
- Level: `{ id, title, strands: Strand[] }`
- Strand: `{ id, title, topicIds: string[] }`

All IDs are stable lowercase identifiers matching a documented safe pattern. Required strings must be non-empty after trimming. IDs must be unique within their defined namespace. Unknown properties may be ignored only where forward compatibility is explicitly safe; invalid required structure must return structured validation errors rather than throw from the dashboard renderer.

An empty `subjects` array is valid for an empty-catalogue state. A subject with no verified strands is allowed only as a clearly marked catalogue placeholder and must not be represented as available learning content. No placeholder curriculum titles or topic names are to be invented.

### Dashboard rendering contract

- `renderDashboard(root, model, actions)` renders into a supplied root and does not query or replace unrelated app DOM.
- Model includes selected level (if any), verified catalogue, local dashboard preferences, and explicit empty/recent/resume state.
- Actions are callbacks supplied by the host for route navigation and level selection.
- Rendering is safe to call more than once; old Notes-owned DOM and handlers are replaced cleanly.
- Empty state explains that verified lesson content is being prepared; it must not imply a learner has completed a subject or strand.
- Subject cards may appear only for verified catalogue records. If there are no verified strands/lessons for a subject, the UI must label that state honestly and avoid a false “Start lesson” action.

### Local state boundary

- Storage key namespace: `bece.notes.v1.*`.
- Only non-sensitive UI preferences are persisted in this milestone (for example, selected JHS level and dashboard display preference).
- No authentication identifiers, profile data, quiz answers, progress, or personal notes are stored by this new module yet.
- Storage access is wrapped so unavailable/blocked localStorage degrades to in-memory defaults without breaking Notes.

---

## Task 1: Establish Notes test harness and baseline contracts

**Files:**
- Create: `tests/notes/fixtures/catalogue-empty.js`
- Create: `tests/notes/notes-catalog.test.js`
- Create: `tests/notes/notes-core.test.js`
- Create: `tests/notes/notes-dashboard.test.js`
- Modify: the existing GitHub Actions workflow only after identifying the actual current workflow file and its Node version/test conventions.

**Interfaces:**
- Tests will import the Notes modules through the repository's existing script/test conventions. If the repository has no module loader for browser scripts, expose pure validation functions through a testable CommonJS-compatible or UMD boundary without changing runtime semantics.
- No production module is implemented in this task.

- [ ] **Step 1: Inspect current test and workflow conventions.** Read the actual `.github/workflows` files and existing test scripts; record the Node version, commands, and browser audit invocation in the implementation commit. Do not invent a `package.json` or add a dependency just to run tests.
- [ ] **Step 2: Write the empty-catalogue contract test.** Add `catalogue-empty.js` and a test asserting schema version 1, a valid empty subjects array, and no fabricated subjects or lesson records.
- [ ] **Step 3: Write lifecycle contract tests.** Assert initialization is idempotent, repeated mount does not duplicate rendered root content, route changes do not register duplicate handlers, and destroy cleans up only Notes-owned resources.
- [ ] **Step 4: Write dashboard contract tests.** Assert the empty catalogue produces an accessible, explicit empty state; no false progress, fake subject cards, or “Start lesson” actions appear.
- [ ] **Step 5: Run the new tests before implementation.** Use the repository's verified test command. Expected result: tests fail because the Notes modules/contracts do not yet exist, not because the harness is broken.
- [ ] **Step 6: Add the focused test command to CI.** Integrate into the existing workflow style and Node version; avoid introducing a second overlapping workflow if the current pipeline has a clear extension point.

**Acceptance:** test harness runs locally/CI; expected RED failures are observed; no runtime code or production behavior changes.

## Task 2: Implement the versioned catalogue validator

**Files:**
- Create: `js/notes/notes-catalog.js`
- Test: `tests/notes/notes-catalog.test.js`

**Interfaces:**
- Export `validateCatalogue(input) -> { valid: boolean, errors: ValidationIssue[] }`.
- Export `getCatalogue() -> Catalogue`, returning the current explicitly empty/verified catalogue source without mutating it.
- Export `getSubjectById(catalogue, subjectId) -> Subject | null`.
- Export `getLevelById(subject, levelId) -> Level | null`.

- [ ] **Step 1: Add failing tests for required top-level fields, schema version, array types, trimmed titles, stable ID pattern, duplicate subject IDs, duplicate level IDs, and duplicate strand IDs within a subject/level.
- [ ] **Step 2: Run the focused catalogue tests and confirm they fail for missing exports/behavior.
- [ ] **Step 3: Implement the smallest pure validator in `notes-catalog.js`.** Do not fetch curriculum remotely and do not add any subject/strand names not verified in the repository or supplied by the owner.
- [ ] **Step 4: Add tests for empty catalogue validity, malformed nested data, null input, unknown schema version, and safe handling of missing optional fields.
- [ ] **Step 5: Run focused tests, then the full existing repository test suite.
- [ ] **Step 6: Commit the catalogue contract and validator.

**Acceptance:** deterministic validation with actionable error paths; empty content is valid; malformed content cannot crash the dashboard; no official-looking placeholder curriculum is introduced.

## Task 3: Add the Notes namespace and lifecycle boundary

**Files:**
- Create: `js/notes/notes-core.js`
- Test: `tests/notes/notes-core.test.js`
- Modify: `index.html` only to load the new Notes scripts in dependency order.
- Modify: `js/07-app-core.js` only at the existing Notes route integration point after exact current call sites are identified.

**Interfaces:**
- `BECE.Notes.init(options) -> { initialized: boolean, errors: ValidationIssue[] }`
- `BECE.Notes.mount(root, routeState) -> void`
- `BECE.Notes.onRouteChange(routeState) -> void`
- `BECE.Notes.destroy() -> void`

- [ ] **Step 1: Add failing tests for repeated init, mount, route changes, and destroy; verify the failure is due to the absent lifecycle API.
- [ ] **Step 2: Implement a single namespace without replacing existing `window.App`, route globals, or helper functions.
- [ ] **Step 3: Make init idempotent and validate required DOM/host dependencies before binding.
- [ ] **Step 4: Ensure all listeners are owned by Notes and removed/reused safely; do not bind global listeners on every render.
- [ ] **Step 5: Integrate the current `#/notes` route through the existing router. Preserve the existing Essays Workshop query route and fallback logic exactly.
- [ ] **Step 6: Add regression checks for direct route load, refresh, browser back/forward, route-away/return, and Essays Workshop entry/return.
- [ ] **Step 7: Run all existing route, responsive, bug-report privacy, and syntax checks. Commit.

**Acceptance:** Notes initializes once; route entry/refresh/back-forward work; Essays Workshop remains reachable and behaviorally unchanged; unrelated app screens are untouched.

## Task 4: Add isolated Notes local preference storage

**Files:**
- Create: `js/notes/notes-state.js`
- Test: add state cases to `tests/notes/notes-core.test.js`

**Interfaces:**
- `readPreference(key, fallback) -> value`
- `writePreference(key, value) -> { saved: boolean }`
- `clearPreference(key) -> void`
- Storage keys are always prefixed `bece.notes.v1.`.

- [ ] **Step 1: Write failing tests for default values, namespace prefixing, invalid key rejection, JSON parse failure, quota/security exceptions, and unavailable localStorage.
- [ ] **Step 2: Verify RED.
- [ ] **Step 3: Implement a tiny storage adapter that catches storage failures and falls back to in-memory state.
- [ ] **Step 4: Test that the adapter cannot clear or overwrite existing legacy keys such as `bece_studied`, quiz history, bookmarks, or essay drafts.
- [ ] **Step 5: Run all tests and commit.

**Acceptance:** Notes preferences work when storage is available and degrade safely when it is not; no existing app key is read, deleted, or modified.

## Task 5: Build the responsive Notes dashboard

**Files:**
- Create: `js/notes/notes-dashboard.js`
- Create: `css/notes.css`
- Modify: `index.html` only to add the Notes stylesheet.
- Test: `tests/notes/notes-dashboard.test.js`

**Interfaces:**
- `renderDashboard(root, model, actions) -> void`
- `buildDashboardModel(catalogue, preferences, learnerSummary) -> DashboardModel`
- `actions.selectLevel(levelId)`, `actions.openSubject(subjectId, levelId)`, and `actions.openRevision()` are host callbacks; actions that cannot be supported yet must not be rendered as active controls.

- [ ] **Step 1: Add failing tests for empty catalogue, verified subjects with no published lessons, verified subjects with published lessons, long titles, missing optional metadata, and safe re-render.
- [ ] **Step 2: Verify RED.
- [ ] **Step 3: Implement the dashboard DOM renderer using semantic elements and textContent/createTextNode for content. Do not inject curriculum strings as raw HTML.
- [ ] **Step 4: Implement mobile-first CSS scoped under a `.notes-` root class. Reuse current theme variables; avoid global selector overrides and fixed widths.
- [ ] **Step 5: Build the dashboard hierarchy: concise welcome/continue area, JHS level selection, subject discovery, saved/revision areas only when meaningful data exists, and a calm empty-content state.
- [ ] **Step 6: Ensure no fake progress percentages, invented lesson names, false “continue” links, or nonfunctional controls are shown.
- [ ] **Step 7: Add reduced-motion support, visible focus, keyboard operation, accessible names, and text wrapping for long titles.
- [ ] **Step 8: Run dashboard tests and inspect light, dark, and auto theme states at narrow mobile and desktop widths. Commit.

**Acceptance:** a real dashboard renders on the existing Notes route; empty content is communicated honestly; no horizontal overflow; controls are functional or visibly unavailable; visual hierarchy gives the learning content area priority.

## Task 6: Add responsive and route regression coverage

**Files:**
- Modify: the actual existing responsive Playwright audit spec/configuration after inspecting the current workflow tree.
- Add: focused Notes browser tests following the existing project convention.

**Interfaces:**
- Browser tests cover the existing deployed app route; they do not write to Firebase or use privileged accounts.
- Tests use empty local catalogue fixtures or deterministic test-only data injection; never seed the shared production Firebase project.

- [ ] **Step 1: Add a route test for `#/notes` direct load and refresh.
- [ ] **Step 2: Add a route test for `#/notes?view=essays` and return to Notes.
- [ ] **Step 3: Add responsive assertions at the existing mobile, tablet, and desktop audit viewports, with special focus on the smallest supported Android width.
- [ ] **Step 4: Assert no document-level horizontal overflow and no dashboard control is clipped or hidden behind fixed app navigation.
- [ ] **Step 5: Run the same existing route matrix and repeated-run checks used by the current responsive workflow.
- [ ] **Step 6: Run the complete CI suite and record exact run links/results. Commit.

**Acceptance:** all Notes-specific browser checks pass without weakening or deleting existing responsive assertions; existing route matrix remains green.

## Task 7: Review, document, and deliver the dashboard preview

**Files:**
- Update: this plan's execution checklist/status only if repository convention permits; otherwise report completion in the PR.
- Update: architecture document only for implementation decisions that materially differ from the approved design.

- [ ] **Step 1: Review the diff for accidental edits to unrelated app systems, generated files, secrets, or production configuration.
- [ ] **Step 2: Verify branch and commit history; all changes must be descendants of the approved test branch.
- [ ] **Step 3: Run all existing checks plus the new Notes test suite; capture pass/fail evidence.
- [ ] **Step 4: Deploy only to the existing `bece-hub-test-preview` Cloudflare Pages project after confirming the deployment target is still the test project and the commit is on the approved branch.
- [ ] **Step 5: Verify the deployed URL, commit identity, direct Notes route, Essays Workshop route, and mobile layout.
- [ ] **Step 6: Present the dashboard preview and request approval before starting the reader/content-renderer plan.

**Acceptance:** dashboard preview is available on the test URL; production app and production data remain unchanged; test evidence and any limitations are reported accurately.

---

## Later plans (separate approval/review units)

These plans are intentionally not bundled into this first implementation:

1. **Reader and content renderer:** curriculum navigation, lesson/part/section contracts, safe typed content blocks, reader layout, TOC, bookmarks/annotations anchors, reading position, diagrams and accessible alternatives.
2. **Activities and assessments:** reusable activity registry, subject-specific activity renderers, question-bank adapters, quiz configuration, attempt lifecycle, scoring, explanations, and history.
3. **Progress and revision:** opened/in-progress/completed/mastered semantics, evidence rules, progress dashboard, revision queue, saved items, missed-question integration, and achievements integration without changing existing achievement behavior.
4. **Offline and sync:** IndexedDB schema/migrations, content package manifests, verified downloads, interruption recovery, storage manager, local progress queue, conflict strategy, and isolated backend/emulator decision.
5. **Curriculum content pipeline:** NaCCA/BECE source register, content validation, authoring workflow, review gates, and strand-by-strand content packages. Content approval is separate from code approval.

## Definition of done for this milestone

- All new tests were observed failing before implementation and pass afterward.
- Existing project tests and regression workflows pass, or every pre-existing failure is clearly reported.
- Notes dashboard works on the existing route and does not affect Essays Workshop.
- Mobile-first layout is verified, with no horizontal overflow.
- Empty curriculum is represented honestly; no invented official content.
- No Firestore rule, production Firebase data, production Pages deployment, or unrelated feature is changed.
- A test deployment is verified before being described as available.
- The owner has reviewed the dashboard before reader implementation begins.
