# BECE Hub Notes — retained navigation and first Maths lesson implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** Implement the approved retained-tab Notes hierarchy and a carefully taught first JHS 1 Mathematics lesson part in the actual app, with repeated mobile/tablet/desktop visual audits.

**Architecture:** Add a focused Notes workspace module that owns the tab stack and renders one selected level at a time using existing curriculum and lesson data. Preserve the existing Notes content validator, reader state, renderer and offline-friendly local preference storage. Keep the lesson in draft state; the workspace offers an explicitly labelled draft preview only.

**Tech Stack:** Existing vanilla JavaScript, CSS, DOM APIs, Node built-in test runner, Playwright responsive UI audit.

**Spec:** `docs/notes-learning-experience-direction.md`; `docs/notes-mathematical-animation-guidelines.md`.

## Global Constraints

- Work only on `feature/notes-learning-experience-implementation-2026-12-27`, based on `test/bug-reporting-centre-preview`.
- Do not merge to main, deploy production, or write to Firebase.
- Preserve existing learner data, legacy progress keys, annotations, bookmarks and offline support.
- Class selection precedes subject selection.
- Mathematics is the only visible subject; all four JHS 1 strands remain visible.
- Retain each deeper level as a parent-aware workspace page. Use a persistent opened-path sidebar on desktop, breadcrumbs for ancestor jumps and a compact Back/Open pages sheet on mobile; never rely on horizontal tab strips.
- The first Mathematics lesson remains draft and uses the verified NaCCA indicator B7.1.1.1.1.
- Multi-base values: cube 100,000; rod 1,000,000; flat 10,000,000; block 100,000,000; ten blocks make 1,000,000,000.
- No page-level horizontal overflow at narrow phone widths; respect reduced-motion preferences.

## Review Focus

1. A tab is opened, selected, closed and revisited without losing unrelated tabs or corrupting the active selection.
2. JHS 2/JHS 3 and unready subjects never display misleading empty or fabricated lessons.
3. Invalid or missing curriculum/lesson content produces a safe fallback instead of breaking Notes.
4. Draft lesson preview remains visibly marked as unpublished and cannot be mistaken for released learner content.
5. Long tab labels, long lesson titles, larger text settings and 320px viewports do not overflow.
6. Refresh/re-entry preserves only safe Notes workspace preferences and never touches legacy learner progress.

---

### Task 1: Durable specification and CI coverage

**Files:**
- Create: `docs/notes-learning-experience-direction.md`
- Create: `docs/notes-mathematical-animation-guidelines.md`
- Create: `docs/superpowers/plans/2026-12-27-notes-workspace-and-first-maths-part.md`
- Create: `.github/workflows/notes-quality.yml`
- Modify: `.github/workflows/responsive-ui-audit.yml`

- [ ] Copy the approved design and mathematical animation documents into this branch and update the approval boundary for isolated implementation.
- [ ] Add a Notes quality workflow that runs `node --test tests/notes/*.test.js` for this branch and pull requests targeting the Notes test branch.
- [ ] Extend the existing responsive audit pull-request trigger to include `test/bug-reporting-centre-preview`; retain its five repeated browser audits and uploaded screenshots.
- [ ] Commit the documents and CI changes.

### Task 2: Responsive workspace page navigation

**Files:**
- Create: `js/notes/notes-workspace.js`
- Create: `tests/notes/notes-workspace.test.js`
- Modify: `index.html`
- Modify: `js/07-app-core.js`
- Modify: `css/notes.css`

**Interfaces:**
- Expose `BECE.NotesWorkspace.createState(initialState?)`, `openPage(state, page)`, `selectPage(state, pageId)`, `closePage(state, pageId)`, `goBack(state)`, `getPath(state, pageId?)` and `renderWorkspace(root, state, renderPage, actions)`; retain compatibility aliases for existing lesson actions.
- Page records contain stable `id`, `level`, `label`, `kind`, `parentId` and validated navigation payload.
- The workspace consumes the existing validated JHS 1 Maths curriculum and lesson package; it does not duplicate curriculum truth.

- [ ] Add failing tests for class-first selection, Mathematics-only visibility, all four strands, retained tab order, tab selection/closure, safe empty states and persistence isolation.
- [ ] Run the new tests and verify the expected failures.
- [ ] Implement the workspace page-history model, parent-aware Back action, breadcrumbs, desktop opened-path sidebar and accessible Open pages dialog/sheet.
- [ ] Add the workspace script before app-core and route the Notes entry point through it.
- [ ] Add mobile-first, theme-aware styling for the compact navigation header, Open pages sheet, desktop sidebar, focus states and reduced-motion handling.
- [ ] Run Notes tests and the full responsive audit.

### Task 3: Curriculum hierarchy and lesson/part navigation

**Files:**
- Modify: `js/notes/notes-workspace.js`
- Modify: `tests/notes/notes-workspace.test.js`
- Modify: `js/notes/notes-reader.js`
- Modify: `tests/notes/notes-reader.test.js`
- Modify: `css/notes.css`

- [ ] Add failing tests for Number → Number and Numeration Systems → draft lesson → Part 1 → section/activity navigation.
- [ ] Verify the draft remains unpublished and the learner can revisit earlier pages through parent navigation, breadcrumbs and Open pages.
- [ ] Render one selected hierarchy level at a time, with the four strands visible at the Mathematics level and the 12 official sub-strands grouped under their proper strand.
- [ ] Add lesson overview and dedicated Part/Section views while preserving reader bookmarks, annotations, font preferences and resume state.
- [ ] Run all Notes tests and inspect the browser audit screenshots.

### Task 4: First Mathematics lesson, Part 1

**Files:**
- Modify: `js/notes/content/mathematics/jhs-1.js`
- Modify: `tests/notes/notes-math-content.test.js`
- Modify: `js/notes/notes-content-renderer.js`
- Modify: `js/notes/notes-math-activities.js`
- Modify: `tests/notes/notes-content-renderer.test.js`
- Modify: `tests/notes/notes-math-activities.test.js`
- Modify: `css/notes.css`

- [ ] Add failing content tests for the verified multi-base model values and exact arithmetic.
- [ ] Build the first part around the NaCCA exemplar: cube 100,000; rod 1,000,000; flat 10,000,000; block 100,000,000; ten blocks = one billion.
- [ ] Include a meaningful model for quantities above one billion, graph/isometric representation, a second exemplar using 10/50/100/200 multiples, and graduated practice.
- [ ] Use visual models only when they accurately represent the mathematical structure; include readable mobile alternatives.
- [ ] Keep the lesson status draft and update outcomes/summary/estimated time honestly based on actual content.
- [ ] Run all Notes tests and the responsive browser audit.

### Task 5: Repeated visual quality passes and review

**Files:**
- Review all Notes workspace, reader, lesson content and CSS changes.
- Review: `.github/scripts/responsive-ui-audit.cjs`

- [ ] Run the five-pass Playwright audit on phone, tablet and desktop.
- [ ] Inspect screenshots and reports for each pass; fix layout defects and repeat.
- [ ] Check dark/light themes, keyboard navigation, reduced motion, long labels, text scaling and no-data states.
- [ ] Review the full diff for accidental changes outside Notes, Firebase, publishing status or legacy learner data.
- [ ] Run the complete Notes test suite and all CI checks.
- [ ] Open a draft PR targeting the Notes test branch only; do not merge or deploy production.
