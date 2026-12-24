# Notes Reader and Mathematics Pilot Implementation Plan

> For agentic workers: REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** Polish the approved Notes dashboard, add a safe interactive lesson reader, and prepare the first verified JHS 1 Mathematics lesson for publication only after content review.

**Architecture:** Extend the current vanilla-JavaScript Notes subsystem without changing the app router. Add a versioned Basic 7 Mathematics curriculum map, validated lesson data, typed DOM/MathML rendering, an isolated local reader-state adapter, and an accessible reader/curriculum view. The first lesson sits under Number → Number and Numeration Systems and focuses on Place Value and Large Numbers.

**Tech Stack:** Existing browser JavaScript and CSS, Node.js 22 built-in test runner, existing Playwright responsive audit, browser-native MathML, existing local Notes storage namespace and Cloudflare Pages test preview. No new runtime dependency.

**Spec:** docs/superpowers/specs/2026-12-24-notes-reader-mathematics-design.md

## Global Constraints

- Repository: muzanjacson12345/bece; work only on test/bug-reporting-centre-preview.
- Base commit for this plan: 6cdb786efdfc236df9ceea86e4549d93f9adc8ac.
- Never edit or publish main, production GitHub Pages, or production Cloudflare Pages.
- Preserve #/notes, #/notes?view=essays, the current router, and forced-hash fallback behavior.
- Preserve Essays Workshop, authentication, profiles, question banks, quiz history, achievements, rewards, bug reports, Screenshot Studio, themes and PWA behavior.
- Keep all Notes learner state local-only in this milestone; do not write Notes data to the shared Firebase project.
- Do not change Firestore rules, Firebase configuration, production data or unrelated services.
- No paid infrastructure and no new runtime dependency.
- Initial Notes subjects remain Mathematics, Integrated Science, ICT, French, Creative Arts, RME, Social Studies, and Career Technology; levels remain JHS 1, JHS 2 and JHS 3.
- Ga remains excluded from Notes; English remains reserved for later.
- Show all four Basic 7 Mathematics strands and all official Basic 7 sub-strands. Only the one reviewed pilot lesson is published; all other content states are honest preparation states.
- Use NaCCA source codes B7.1.1.1 and B7.1.1.1.1 in lesson provenance. Use original explanatory language and examples, not copied curriculum exemplars.
- All lesson content is data validated before rendering. Do not inject arbitrary HTML, run content-supplied scripts or accept untrusted attributes.
- Keep the existing service-worker activation cleanup statement unchanged; only add local assets and increment the cache version.
- Every behavior change follows TDD: write the test first, watch the expected failure, implement the smallest behavior, and rerun focused plus full tests.
- Do not claim the preview is ready until the test deployment and the exact deployed commit are verified.

## Review Focus

1. The narrowest supported Android width and large text must not split a subject title mid-word or cause overflow — Task 1 browser assertion.
2. Invalid or partially malformed lesson packages must show a safe fallback without blanking the Notes route — Task 3 and Task 4 tests.
3. MathML trees must reject script-like tags, unsafe attributes, excessive nesting and invalid text values while retaining an accessible text alternative — Task 4 tests.
4. Repeated reader entry, lesson switching and Notes/Essays route changes must not duplicate listeners or overwrite Essays content — Tasks 6–8 browser tests.
5. A learner without localStorage, with malformed saved JSON, or with a stale saved section must still be able to read and navigate — Task 6 state tests and Task 7 reader tests.

---

## Task 1: Polish the 320px dashboard title layout

**Files:**
- Modify: .github/scripts/responsive-ui-audit.cjs
- Modify: css/notes.css

**Interfaces:**
- The existing audit launches the actual app at eight viewport sizes, including phone-320, and audits #/notes.
- Keep the two-column subject grid; at the narrowest widths a subject icon/title may stack vertically, but text must remain readable and never break inside a word.

- [ ] Step 1: Add a browser assertion on the 320px Notes dashboard that locates the Mathematics subject title, verifies computed word breaking is normal (not anywhere/break-all), and checks the text occupies one natural line without escaping its card.
- [ ] Step 2: Run the responsive audit against the unchanged CSS. Expected: the new assertion fails specifically because the Mathematics title is allowed to wrap within the word.
- [ ] Step 3: Update the max-width 399px Notes card layout to stack the icon and title as needed, use normal word wrapping, and retain comfortable touch targets and card spacing.
- [ ] Step 4: Run the responsive audit again. Expected: the Mathematics label remains whole at 320px and existing viewports have no overflow or clipped controls.
- [ ] Step 5: Commit the audit regression and CSS polish.

## Task 2: Add the verified Basic 7 Mathematics curriculum map

**Files:**
- Create: js/notes/notes-math-curriculum.js
- Modify: js/notes/notes-catalog.js
- Modify: tests/notes/notes-catalog.test.js
- Modify: index.html

**Interfaces:**
- New API: BECE.NotesMathCurriculum.getJhs1() returns a frozen curriculum map with subjectId, levelId, sourceReferences and four ordered strands.
- Each strand has stable id, exact official title, and official sub-strands. Each sub-strand contains stable id, exact source title, and child subtopics with availability status and any published lesson reference.
- Catalogue exposes Mathematics/JHS 1 as a navigable subject while retaining existing stable subject/level IDs and the empty states for other subjects and levels.
- The published lesson reference is math-jhs1-place-value-large-numbers. Its visible title is Place Value and Large Numbers.

- [ ] Step 1: Add tests for the four ordered Basic 7 strand titles and all twelve Basic 7 sub-strand titles exactly as recorded in the source map.
- [ ] Step 2: Add tests that all twelve sub-strands are visible, the Number and Numeration Systems source audit is tracked, every sub-strand remains in preparation, and no lesson is published before review.
- [ ] Step 3: Add tests that the source metadata records the NaCCA Mathematics CCP, September 2020 edition, URL, B7.1.1.1 and B7.1.1.1.1.
- [ ] Step 4: Run node --test tests/notes/notes-catalog.test.js. Expected: fail because the Mathematics source map and nested catalogue data do not exist yet.
- [ ] Step 5: Implement the source map and integrate it with the existing catalogue without mutating the frozen base records or changing other subjects. Keep topics empty until the reviewed lesson package is ready.
- [ ] Step 6: Add the new script before notes-catalog.js in index.html and add it to the service-worker asset list in the later PWA task only.
- [ ] Step 7: Run the focused catalogue tests and the full Notes suite. Expected: all curriculum-map assertions pass; the other seven subjects and JHS 2/JHS 3 remain without invented content.
- [ ] Step 8: Commit.

Publication is a separate final gate in Task 9: update the unit/topic status only after the completed lesson passes schema validation, answer-key verification, interaction tests, curriculum review, accessibility checks, and the full responsive audit.

## Task 3: Define and validate typed lesson packages

**Files:**
- Create: js/notes/notes-content-validation.js
- Create: tests/notes/notes-content-validation.test.js

**Interfaces:**
- Export validateLesson(lesson) returning { valid: boolean, errors: { path: string, message: string }[] }.
- A lesson requires schemaVersion, stable id, subjectId, levelId, title, summary, contentVersion, status, curriculumReferences, sourceReferences and ordered sections.
- Sections require stable id, title and typed blocks.
- Initial allowed block types: paragraph, heading, key-idea, list, worked-example, table, math, place-value-explorer, and quick-check.
- A math block contains a restricted MathML AST plus a human-readable alternative. No raw HTML, event-handler property, arbitrary attributes, remote script, unknown activity or unknown block type is allowed.
- Enforce bounded string lengths, bounded array sizes, stable IDs, unique section/block IDs, valid references, bounded MathML depth/node count, and valid answer-option references.

- [ ] Step 1: Write tests for valid lesson metadata and a valid empty lesson-section boundary.
- [ ] Step 2: Write tests for missing IDs/titles, duplicate IDs, unsupported schema versions, unknown blocks, unsafe keys/attributes, malformed MathML, excessive nesting, oversized content and invalid quick-check answer IDs.
- [ ] Step 3: Run node --test tests/notes/notes-content-validation.test.js. Expected: fail because the validator module does not exist.
- [ ] Step 4: Implement the pure validator with structured errors and no DOM dependencies.
- [ ] Step 5: Run focused and full Notes tests. Expected: all validator cases pass and malformed content never throws.
- [ ] Step 6: Commit.

## Task 4: Build the safe typed content renderer and native MathML renderer

**Files:**
- Create: js/notes/notes-content-renderer.js
- Create: tests/notes/notes-content-renderer.test.js

**Interfaces:**
- Export renderBlocks(documentRef, blocks, options) returning a list/container of created DOM nodes.
- Consume only blocks that have passed Task 3 validation.
- Render all prose through textContent/text nodes. Never use innerHTML or insertAdjacentHTML for lesson data.
- Render mathematical AST nodes only from a fixed MathML element allowlist using the MathML namespace. Do not copy content-supplied attributes.
- Wrap each equation with an accessible text alternative. Use semantic headings, lists and tables. The place-value explorer and quick check are rendered by allowlisted adapters passed in options, not by dynamic code named in content.
- Unknown/malformed content must produce a safe content notice rather than throw or silently render arbitrary markup.

- [ ] Step 1: Write DOM-contract tests for each supported block and for text that looks like HTML/script markup.
- [ ] Step 2: Write MathML namespace, element allowlist, no-arbitrary-attributes and accessible-alternative tests.
- [ ] Step 3: Run the focused renderer test. Expected: fail because the renderer does not exist.
- [ ] Step 4: Implement the renderer using createElement, createElementNS, createTextNode, setAttribute from fixed values, and textContent.
- [ ] Step 5: Verify that malicious-looking lesson text is displayed as literal text, not executable markup, and that invalid MathML never creates a script or unknown element.
- [ ] Step 6: Run focused and full Notes tests, then commit.

## Task 5: Create the Mathematics pilot content and interactive learning blocks

**Files:**
- Create: js/notes/content/mathematics/jhs-1.js
- Create: js/notes/notes-math-activities.js
- Create: tests/notes/notes-math-content.test.js
- Create: tests/notes/notes-math-activities.test.js

**Interfaces:**
- Export getLessonById(id), getLessons(), and getCurriculumReference() from the Mathematics content package.
- Publish lesson ID math-jhs1-place-value-large-numbers under the Number and Numeration Systems → Place Value and Large Numbers curriculum path.
- The lesson must include a clear learning intention, prior-knowledge bridge, guided explanation, place-value chart, original worked examples, expanded-form reasoning, a summary and a short formative quick check.
- Explain powers of ten and the idea of representing very large quantities; align the learning to B7.1.1.1 and B7.1.1.1.1. Do not pretend this one lesson covers all of rounding/significant figures in B7.1.1.1.
- Place Value Explorer API: renderPlaceValueExplorer(documentRef, config) returns an accessible interactive component. Selecting each digit updates the selected state, place name, value and live announcement. All digit controls work by keyboard and touch.
- Quick-check adapter supports selecting/changing an answer before submission, submitting, revealing feedback and trying again. It awards no EXP, Gems or Coins.

- [ ] Step 1: Add tests for lesson identity, subject/level, exact curriculum codes, source provenance, ordered sections and learning outcomes.
- [ ] Step 2: Add tests for the illustrative number's digit/place/value mapping and the ten-power expanded form.
- [ ] Step 3: Add interaction tests that select different digits, update aria-pressed and show the correct place/value; test repeated activation and keyboard buttons.
- [ ] Step 4: Add quick-check tests for answer change, submit, correct/incorrect feedback and retry without reward side effects.
- [ ] Step 5: Run the focused Math tests. Expected: fail because the content pack and activity renderer do not exist.
- [ ] Step 6: Implement the original Mathematics content package and two allowlisted activity renderers.
- [ ] Step 7: Run focused, validator and renderer tests plus the full Notes suite. Expected: all lesson content passes the validator and each interaction behaves deterministically.
- [ ] Step 8: Commit.

## Task 6: Add isolated local reader state

**Files:**
- Create: js/notes/notes-reader-state.js
- Create: tests/notes/notes-reader-state.test.js

**Interfaces:**
- Export getLessonState(lessonId), setFontSize(size), setPosition(lessonId, sectionId), toggleBookmark(lessonId), saveAnnotation(lessonId, sectionId, text), and removeAnnotation(lessonId, sectionId).
- Store only reader font size, bookmark IDs, last-read section/position and optional annotation text under bece.notes.v1.*.
- Use the existing NotesStorage boundary; no direct Firebase access and no new storage namespace.
- Reject invalid IDs, unreasonable text lengths and stale values safely. On blocked or malformed storage, preserve the current session with the existing in-memory fallback.

- [ ] Step 1: Write tests for defaults, font-size changes, position saves, bookmark toggling, annotation save/remove and persistence across state instances.
- [ ] Step 2: Write tests for malformed JSON, unavailable/throwing localStorage, invalid IDs, stale section IDs, overlong annotations and isolation from other Notes keys.
- [ ] Step 3: Run the focused state tests. Expected: fail because the reader-state module does not exist.
- [ ] Step 4: Implement the adapter on top of NotesStorage.
- [ ] Step 5: Run focused and full Notes tests, then commit.

## Task 7: Build the responsive reader and Mathematics curriculum navigation

**Files:**
- Create: js/notes/notes-curriculum-view.js
- Create: js/notes/notes-reader.js
- Modify: js/notes/notes-dashboard.js
- Modify: css/notes.css
- Modify: tests/notes/notes-dashboard.test.js
- Create: tests/notes/notes-curriculum-view.test.js
- Create: tests/notes/notes-reader.test.js

**Interfaces:**
- Curriculum API: renderCurriculumView(root, subject, level, actions) renders all available strands and official sub-strands in source order. Each sub-strand shows either its published topic/lesson controls or a clear preparation label.
- Reader API: renderReader(root, lesson, state, actions) renders the focused lesson UI; it does not own app routing or persistence.
- Reader controls: Back, contents list, font size controls, progress display, bookmark, section annotation, and previous/next states. Use only real destinations; with one published lesson, the next-lesson area is disabled/explained rather than linking to an empty page.
- Contents navigation scrolls to section headings, updates the current position and preserves it locally. Font-size choice is persisted locally.
- Reader layout is mobile-first, theme-aware, zoom-safe, keyboard operable, accessible and reduced-motion aware.
- Dashboard exposes “Open subject” when that subject/level has verified curriculum navigation, not merely because a lesson count exists. It must not show a false “Start lesson” action for empty subjects.

- [ ] Step 1: Write tests for the four always-visible Math strands, official sub-strand order, the one available lesson link, and honest preparation states.
- [ ] Step 2: Write tests for reader heading hierarchy, section/TOC navigation, font-size actions, bookmark/annotation feedback, progress/position display, back/previous/next and invalid lesson fallback.
- [ ] Step 3: Add dashboard tests that curriculum browse entry appears only for a verified map and unavailable subjects remain clearly empty.
- [ ] Step 4: Run focused curriculum/dashboard/reader tests. Expected: fail because the curriculum view and reader modules do not exist and dashboard has no curriculum browse action.
- [ ] Step 5: Implement the curriculum view, reader and dashboard action contract.
- [ ] Step 6: Add polished responsive CSS; use compact controls on mobile and an uncluttered reading column on wider screens.
- [ ] Step 7: Run focused and full Notes tests. Expected: all curriculum and reader contract tests pass.
- [ ] Step 8: Commit.

## Task 8: Integrate with the existing Notes route and PWA shell

**Files:**
- Modify: js/07-app-core.js
- Modify: index.html
- Modify: sw.js
- Modify: .github/workflows/bug-report-quality.yml
- Modify: tests/notes/notes-core.test.js where a host-independent contract can be added

**Interfaces:**
- The current #/notes and Essays route remain the only routing destinations; reader/curriculum navigation is in-page state within #/notes.
- The existing renderNotesDashboard host function supplies openSubject and openLesson callbacks and restores the dashboard/subject view on Back. Do not replace the app router or general document-level route handlers.
- Load modules in dependency order before js/07-app-core.js.
- Precache all new Notes modules and lesson content as app-shell assets. Increment bece-v179 to the next cache version. Preserve the exact activation cleanup filter ks.filter(k => k !== CACHE).
- Update JavaScript syntax validation to cover the newly added nested Notes modules. Keep Node 22 and the existing node:test convention.

- [ ] Step 1: Add a host contract test or route audit assertion for curriculum entry, reader entry and Back to curriculum/dashboard without changing the hash.
- [ ] Step 2: Run focused test/audit. Expected: fail because app-core does not yet connect the new Notes views.
- [ ] Step 3: Add the narrow app-core callbacks and script tags in dependency order.
- [ ] Step 4: Update the service-worker asset list and cache version only; assert the existing cleanup policy remains unchanged.
- [ ] Step 5: Extend syntax validation for js/notes nested JavaScript and keep existing bug-report/Firestore checks intact.
- [ ] Step 6: Run all Notes tests, all browser JavaScript syntax checks, bug-report guardrails and Firestore emulator tests. Expected: all green; no rule/config changes.
- [ ] Step 7: Commit.

## Task 9: Browser acceptance, review and test preview

**Files:**
- Modify: .github/scripts/responsive-ui-audit.cjs
- Modify: .github/workflows/responsive-ui-audit.yml only if the current path triggers need an additional new content path (the existing js/** and css/** globs should already cover the new files).

**Interfaces:**
- Browser checks use the existing Playwright installation, server and eight configured viewports. Do not introduce another browser-test workflow.
- No privileged account or Firebase write is required.
- The five-repeat responsive matrix remains intact.

- [ ] Step 1: Add browser checks for the Mathematics curriculum map and its four strands, Place Value lesson open/back, TOC jumps, font-size controls, bookmark/annotation feedback, Place Value Explorer digit selection and quick-check retry.
- [ ] Step 2: Add route regression checks for direct #/notes, refresh, Essays view and return, browser back/forward, themes and selected-level persistence.
- [ ] Step 3: Assert no page-level JavaScript errors, no horizontal overflow, no clipped controls, no MathML overflow and no fixed navigation obstruction at 320/360/390/430/tablet/desktop widths.
- [ ] Step 4: Run the responsive workflow five times. Expected: five consecutive runs with zero audit failures and no page-level JavaScript errors; report any transient existing Firebase listener HTTP noise separately.
- [ ] Step 5: Run the full repository quality workflows and inspect all changed paths/diffs.
- [ ] Step 6: Perform a separate whole-branch self-review because no independent reviewer subagent is available. Fix any critical/important finding with a regression test and rerun the full suite.
- [ ] Step 7: Confirm the branch and target are still test/bug-reporting-centre-preview and bece-hub-test-preview. Deploy only to that test project after all checks pass.
- [ ] Step 8: Verify deployed commit identity, direct Notes load, Mathematics route, lesson interactions, Essays route and mobile screenshots.
- [ ] Step 9: Present the preview and list any deferred minor polish. Do not merge or publish production.

---

## Definition of done

- Mathematics JHS 1 shows all four official strands and all twelve official sub-strands.
- Place Value and Large Numbers is the only first lesson candidate; it remains in preparation until the completed content package and its interactions pass review, after which it may be the first published lesson. Other curriculum areas show truthful preparation states.
- Lesson content is validated, source-tagged, original, safe to render and accessible.
- Place Value Explorer and Quick Check work on touch and keyboard.
- Reader font size, last-read position, bookmarks and annotations persist locally and degrade safely when storage is unavailable.
- Dashboard title polish and responsive reader pass the existing eight viewport matrix and five consecutive repeats.
- #/notes and Essays behavior remain intact. No new Firebase writes, Firestore rule changes, production config changes or production deployments.
- All new tests were observed failing before implementation and pass afterward.
- Full project quality checks pass, or any pre-existing failure is documented precisely.
- The test deployment is verified against the exact branch commit.
