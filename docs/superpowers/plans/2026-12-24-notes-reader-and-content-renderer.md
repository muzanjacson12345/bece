# BECE Hub Notes Reader and Content Renderer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a safe, accessible, mobile-first lesson reader and typed content renderer inside the existing Notes subsystem, ready for verified subject content without inventing curriculum.

**Architecture:** Extend the existing `BECE.Notes` boundary and preserve the app router. Add validated hierarchical navigation, immutable/versioned lesson contracts, a whitelist-based renderer, and a focused reader shell. Keep learner data local-only until an isolated backend and separate sync approval exist.

**Tech Stack:** Existing vanilla JavaScript, CSS, browser DOM APIs, Node.js built-in test runner, and existing GitHub Actions/Playwright workflows. No new runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-24-notes-platform-design.md`

## Global Constraints

- Repository: `muzanjacson12345/bece`; work only on `test/bug-reporting-centre-preview`.
- Never edit or publish `main`, production GitHub Pages, or production Cloudflare Pages.
- Preserve `#/notes`, `#/notes?view=essays`, the existing router, and forced-hash fallback behavior.
- Preserve Essays Workshop, question banks, quiz history, authentication, profiles, achievements, bug reports, Screenshot Studio, gems/coins, themes, and PWA behavior.
- Initial subjects remain Mathematics, Integrated Science, ICT, French, Creative Arts, RME, Social Studies, and Career Technology; levels remain JHS 1, JHS 2, and JHS 3.
- Ga remains excluded; English remains reserved for a later phase.
- Never invent NaCCA strands, topics, outcomes, facts, examples represented as official curriculum, or answer keys.
- No Notes progress, annotations, attempts, or content writes to the shared Firebase project while test and production share it.
- No Firestore rules, Firebase configuration, or production data changes. Service-worker asset precaching may be extended for new Notes shell modules; keep the existing activation cleanup strategy unchanged and bump the cache version when required to refresh the shell.
- Keep published content immutable by version; a changed lesson receives a new version.
- Render only whitelisted typed blocks; never inject lesson content as arbitrary HTML.
- All controls must work, be keyboard/touch accessible, and respect reduced motion and light/dark/auto themes.
- Test first: observe RED, implement the smallest safe change, then run focused and regression suites.
- Deploy only to the test Pages project after automated checks pass.

## Review Focus

1. A malformed or unknown content block inside an otherwise valid lesson must produce a safe local fallback without crashing the lesson.
2. A very long lesson, long heading, formula, or diagram description must remain readable at 320px width and 200% text zoom without horizontal overflow.
3. Direct links, refresh, browser back/forward, and switching to/from Essays Workshop must preserve the existing host route.
4. A stale or unavailable lesson ID must show a recoverable not-found state rather than a blank reader or silently opening another lesson.
5. Re-entering the reader repeatedly must not duplicate keyboard handlers, scroll listeners, progress events, or interactive controls.

---

## Scope and phase boundary

This plan builds the reader foundation and content renderer, plus one narrowly scoped **draft-only JHS 1 Mathematics pilot** used to exercise the content schema and Maths activity adapters. That pilot must remain unpublished and outside the learner-facing catalogue until the Reader preview is approved. It does not implement the full activity engine, quiz/assessment engine, mastery model, spaced-repetition queue, cloud sync, offline package manager, CMS, or bulk curriculum authoring. Those remain separate plans and approval gates.

Do not seed the learner-facing catalogue with fake Mathematics lessons. The draft pilot is grounded in the NaCCA Basic 7 curriculum and is not a published lesson. The first subject content-authoring and publishing phase remains **Mathematics**, beginning with a full NaCCA/WAEC source audit and JHS 1–3 curriculum mapping before any lesson is published.

## Repository integration map

- `js/notes/notes-core.js`: existing lifecycle and route boundary; extend only the narrow mount/render dispatch.
- `js/notes/notes-catalog.js`: existing subject/level catalogue; add validated hierarchy accessors only where needed.
- `js/notes/notes-navigation.js`: new subject/level/strand/topic/subtopic navigation model.
- `js/notes/notes-content-validation.js`: lesson, hierarchy, metadata, and typed-block validation.
- `js/notes/notes-content-renderer.js`: safe DOM renderer for approved block types.
- `js/notes/notes-reader.js`: full-screen reader renderer, TOC, reading progress, font controls, bookmarks, and local annotations.
- `js/notes/notes-reader-state.js`: local-only reader state adapter built on the existing Notes storage boundary.
- `js/notes/notes-curriculum-view.js`: source-backed Mathematics curriculum browser with an explicitly labelled draft-preview entry.
- `js/notes/notes-math-curriculum.js`: source-backed JHS 1 Mathematics strand/sub-strand outline; no published topics.
- `js/notes/notes-math-activities.js`: accessible, reusable Place Value Explorer and Quick Check adapters.
- `js/notes/content/mathematics/jhs-1.js`: draft-only first Mathematics lesson package; not added to learner-facing catalogue.
- `js/notes/notes-reader.js`: new reader shell, TOC, text-size controls, reading progress, and previous/next navigation.
- `css/notes.css`: Notes-scoped reader and navigation styles; preserve dashboard styles.
- `index.html`: add new scripts in dependency order only.
- `js/07-app-core.js`: change only the existing Notes route integration point if needed; do not add a competing router.
- `tests/notes/`: contract, validator, navigation, renderer, reader, and accessibility tests.
- `.github/scripts/responsive-ui-audit.cjs`: extend existing browser checks without removing existing assertions.
- `sw.js`: precache each new Notes shell module and the draft Maths package; retain the existing cache cleanup policy. Current test cache version: `bece-v181`.

## Interfaces

### Lesson record

A lesson record must include:
- `schemaVersion: 1`
- stable `id`, `contentVersion`, `subjectId`, `levelId`
- `title`, `summary`, ordered `parts`
- each part contains ordered `sections`; each section contains typed `blocks`
- `curriculumReferences` and `sourceReferences`
- optional `learningOutcomes`, `priorKnowledge`, and `estimatedMinutes`
- `status: 'draft' | 'review' | 'published'`

Published lessons require at least one valid curriculum reference, source reference, and real content block. Draft and review lessons may have incomplete outlines. Test fixtures may use explicitly test-only references; they must never enter production catalogue data.

### Content block

Blocks use direct, type-specific fields (not arbitrary HTML and not an unvalidated HTML string). The validated initial types are:
- `paragraph`, `heading`, `key-idea`, `list` (optional ordered mode)
- `worked-example`, `table`, `math` (bounded MathML plus a text alternative)
- `place-value-explorer`, `quick-check` (host-rendered activity adapters)

MathML is restricted to a safe element/attribute allowlist, a maximum nesting depth of 12, at most 100 nodes, and bounded text. IDs are stable and unique at lesson, part, section, block, step, and option levels where applicable. Unknown fields and block types are rejected. The renderer must still show a local fallback if it encounters unknown or malformed content from a stale cache.

### Reader API

- `BECE.NotesNavigation.buildTree(catalogue, contentIndex, subjectId, levelId)`
- `BECE.NotesContentValidation.validateLesson(lesson)`
- `BECE.NotesContentRenderer.renderBlocks(document, blocks, options)`
- `BECE.NotesReader.renderReader(root, lesson, state, actions)`
- `BECE.NotesReaderState.createReaderStateApi()`
- `BECE.NotesReader.mount(root, lesson, context, actions)`
- `BECE.NotesReader.unmount(root)`

Reader actions are host callbacks: `openLesson(lessonId)`, `openPrevious()`, `openNext()`, `setTextScale(scale)`, and `onReadingPosition(position)`. Do not render controls when their callback or destination is unavailable.

---

## Task 1: Add lesson and typed-block contracts

**Files:**
- Create: `js/notes/notes-content-validation.js`
- Create: `tests/notes/notes-content-validation.test.js`
- Test fixtures are defined inline in the test module to keep them clearly test-only.

- [x] Write failing tests for required lesson fields, stable IDs, schema version, content version, ordered parts/sections, curriculum references, source references, metadata, and allowed publication states.
- [x] Write failing tests for supported block types, missing required fields, duplicate part/section/block IDs, malformed MathML, unsafe fields, and unknown block types.
- [x] Run the focused tests and observe RED before implementing the validator.
- [x] Implement pure `validateLesson(lesson)` validation returning structured issues with exact paths; it does not mutate input and does not throw on null/malformed values.
- [x] Add tests proving published lessons without curriculum/source references or real content blocks are rejected.
- [x] Run focused Notes tests and existing syntax/quality checks; commit.

**Acceptance:** malformed content is rejected deterministically; unknown block types and unsafe fields are identified without crashing; published empty shells are rejected. Verified in the current suite (84 tests at the last green code-check run).

## Task 2: Build hierarchical Notes navigation

**Files:**
- Create: `js/notes/notes-navigation.js`
- Modify: `js/notes/notes-catalog.js` only if required for validated hierarchy lookup.
- Create: `tests/notes/notes-navigation.test.js`

- [ ] Write failing tests for Subject → Level → Strand → Topic → Subtopic → Lesson traversal using the explicit `contentIndex` contract, stable IDs, and source order.
- [ ] Add tests for unresolved topic/subtopic/lesson references, stale IDs, duplicate IDs, and a subject with no verified published lessons.
- [ ] Run focused tests and observe RED.
- [ ] Implement `buildTree(catalogue, contentIndex, subjectId, levelId)` and safe lookup helpers; do not fabricate missing nodes or infer curriculum ordering.
- [ ] Add navigation-selection tests showing that changing subject/level cannot accidentally retain an invalid descendant lesson.
- [ ] Run all Notes tests and route regression checks; commit.

**Acceptance:** hierarchy is deterministic and source-driven; empty or stale paths produce recoverable states.

## Task 3: Implement the safe typed content renderer

**Files:**
- Create: `js/notes/notes-content-renderer.js`
- Create: `tests/notes/notes-content-renderer.test.js`
- Modify: `css/notes.css`

- [ ] Write failing renderer tests for every allowed block type and its semantic DOM output.
- [ ] Add tests for text escaping via `textContent`, safe link/image handling, missing diagram alt text, oversized tables, invalid payloads, and unknown block fallbacks.
- [ ] Run focused tests and observe RED.
- [ ] Implement `renderBlocks(document, blocks, options)` using DOM creation and text nodes only; reject unsafe URL schemes and arbitrary markup.
- [ ] Render formulas and worked examples with readable semantic structure; do not depend on a new math-rendering library in this phase.
- [ ] Add accessible image/diagram captions and alternatives; decorative images must be explicitly marked decorative.
- [ ] Add CSS for readable prose width, headings, formulas, worked examples, tables, diagrams, source notes, and fallback blocks.
- [ ] Run focused renderer tests and all existing Notes tests; commit.

**Acceptance:** all supported blocks render safely; unknown blocks fail locally; no block can inject script or arbitrary HTML into the app.

## Task 4: Prepare the draft-only JHS 1 Mathematics pilot

**Files:**
- Create: `js/notes/notes-math-activities.js`
- Create: `js/notes/content/mathematics/jhs-1.js`
- Modify: `js/notes/notes-content-validation.js` for learning outcomes, prior knowledge, estimated time, source page references, and ordered lists.
- Modify: `js/notes/notes-content-renderer.js` to use the registered Maths activity adapters.
- Tests: `tests/notes/notes-math-curriculum.test.js`, `notes-math-content.test.js`, and `notes-math-activities.test.js`.

- [x] Verify the JHS 1 (Basic 7) Mathematics strand/sub-strand outline against the official NaCCA curriculum; keep JHS 2–3 and all other subjects unfilled until mapped.
- [x] Begin with the Number and Numeration Systems sub-strand and attach the verified B7.1.1.1 / B7.1.1.1.1 reference and source page.
- [x] Create one original lesson package, `Place Value and Large Numbers`, with `status: 'draft'`, explicit learning outcomes, prior knowledge, reading time, source references, and ordered parts/sections.
- [x] Add the accessible Place Value Explorer and Quick Check adapters; verify answer changes, submit feedback, retry behavior, and safe invalid-data states.
- [x] Ensure the draft lesson is not linked as a published topic, cannot be started from the dashboard, and grants no XP, Gems, Coins, or other rewards.
- [x] Load and precache the Maths pilot modules; advance the app-shell cache to `bece-v181` while preserving the existing activation cleanup policy.
- [x] Run the curriculum, content, activity, renderer, privacy, syntax, and responsive regression tests.

**Acceptance:** the Maths pilot is a source-linked, immutable draft only. No learner-facing lesson is published before the Reader preview approval and a separate content review.

---

## Task 5: Build the reader shell and navigation controls

**Files:**
- Create: `js/notes/notes-reader.js`
- Modify: `js/notes/notes-core.js` and `index.html` for lifecycle integration and script order.
- Modify: `css/notes.css`
- Create: `tests/notes/notes-reader.test.js`

- [ ] Write failing tests for reader mount/unmount idempotence, lesson title/summary, contents navigator, current section, previous/next availability, text-size controls, and reading-position updates.
- [ ] Add tests for stale lesson state, missing navigation callbacks, keyboard operation, focus return, and repeated mount cleanup.
- [ ] Run focused tests and observe RED.
- [ ] Implement the reader shell around validated lesson records and the typed renderer; never render an invalid or unpublished lesson as learner content.
- [ ] Add a compact mobile contents navigator, readable content column, adjustable text scale, visible reading progress, and previous/next lesson controls.
- [ ] Keep bookmarks and annotations as explicit later-phase integrations; do not show nonfunctional controls or write them to Firebase in this plan.
- [ ] Add safe not-found and unavailable-content states with a clear return-to-subject action.
- [ ] Run reader tests and existing Notes tests; commit.

**Acceptance:** a validated lesson can be read and navigated on mobile and desktop; reader teardown is safe; no inert controls or learner-data cloud writes exist.

## Task 6: Integrate the reader with the existing Notes route

**Files:**
- Modify: `js/notes/notes-core.js`
- Modify: `js/07-app-core.js` only at the existing Notes integration point.
- Modify: `index.html`
- Create: `tests/notes/notes-route.test.js`

- [ ] Write failing route tests for opening a valid lesson, returning to subject navigation, direct load/refresh, browser back/forward, and Essays Workshop entry/return.
- [ ] Add tests for invalid/stale lesson IDs and route-away/return repeated lifecycle.
- [ ] Run focused route tests and observe RED.
- [ ] Integrate reader state through the existing router's supported route mechanism; preserve `#/notes?view=essays` behavior exactly.
- [ ] Ensure route entry does not register duplicate global handlers or reset unrelated app state.
- [ ] Run Notes tests, bug-report privacy tests, Firestore authorization tests, syntax checks, and existing responsive audits; commit.

**Acceptance:** the existing app remains stable; Notes lessons are reachable through the current route system; Essays Workshop and unrelated screens are unchanged.

## Task 7: Accessibility, responsive verification, and preview

**Files:**
- Modify: `css/notes.css`
- Modify: `.github/scripts/responsive-ui-audit.cjs`
- Tests: `tests/notes/`

- [ ] Add browser assertions for 320, 360, 390, 430, 768, 1024, 1366, and 1920px widths, plus 200% text zoom where supported.
- [ ] Add browser checks for no horizontal overflow, visible focus, keyboard TOC operation, screen-reader labels, reduced motion, light/dark/auto themes, and reader navigation.
- [ ] Add long-content fixtures: long headings, large tables, formulas, missing diagrams, and malformed blocks.
- [ ] Run five consecutive responsive audits and inspect screenshots for the narrowest phone, a typical phone, and desktop.
- [ ] Run the complete CI regression suite and record exact run links and any existing unrelated network noise.
- [ ] Review the diff for unintended app, Firebase, service-worker, production, or learner-data changes; self-review separately if no independent reviewer tool is available.
- [ ] Deploy only to the test Pages project after checks pass and provide the Reader preview for owner approval.

**Acceptance:** no route regressions, no horizontal overflow, no critical accessibility failures, and test preview deployment matches the verified commit.

---

## Completion gate

Stop after the Reader preview. Do not implement activities, assessments, bookmarks/annotations persistence, progress/mastery, offline packages, cloud sync, CMS, or subject curriculum authoring until the next plan and the relevant preview approval.

**Subject sequencing decision:** Mathematics is first in the subsequent content-authoring phase. Its plan must begin with official NaCCA JHS Mathematics curriculum extraction and cross-checking against the current WAEC BECE school-candidate guidance. The first published Mathematics strand/lesson must be selected from verified JHS 1–3 curriculum evidence, with source references attached to the content record. No other subject begins before the Mathematics pilot is reviewed.
