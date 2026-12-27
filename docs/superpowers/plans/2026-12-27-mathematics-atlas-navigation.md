# Mathematics Atlas Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refine BECE Hub Notes into a distinctive, representation-led curriculum experience with persistent desktop navigation and a purpose-designed mobile quick switcher.

**Architecture:** Keep the existing vanilla JavaScript/CSS Notes architecture and curriculum identifiers. Separate presentation helpers for strand identity, compact location context, desktop curriculum tree and mobile quick switcher; derive all navigation from the existing retained-page and curriculum state. Use local SVG artwork and semantic theme tokens; do not add runtime dependencies.

**Tech Stack:** Existing HTML, CSS, vanilla JavaScript, existing Notes test harness, Playwright responsive UI audit.

**Spec:** `docs/superpowers/specs/2026-12-27-mathematics-atlas-navigation-design.md`

## Global Constraints

- Preserve Class → Subject → Strand → Topic → Subtopic → Lesson → Part → Section → Activity.
- Class selection comes before subject selection.
- JHS 1 Mathematics remains the only completed/visible subject; preserve the four Mathematics strands.
- Do not mark draft Mathematics content as published.
- Preserve curriculum IDs, learner progress, bookmarks, annotations, font preferences, resume state and offline support.
- No Firebase writes, destructive tests, production deployment or merge.
- No new UI framework, icon library or animation dependency.
- Mobile must not display a squeezed desktop sidebar or horizontal page-tab strip.
- Respect light/dark themes, reduced motion, keyboard navigation and touch usability.

## Review Focus

- **Long curriculum names:** long strand/topic/lesson names must wrap without clipping or horizontal page overflow. Test long names at 320px.
- **Empty/recent history:** quick switcher must remain useful with zero, one and many retained pages; no fake destinations. Test empty and single-page state.
- **Duplicate path/history items:** a current ancestor must not appear as a misleading duplicate recent destination. Test overlapping recent and ancestry entries.
- **Deep navigation and parent relationships:** Back must follow the true parent while quick-switching changes destination without corrupting ancestry. Test Activity → Section → Part and switching between retained pages.
- **Theme and motion preferences:** all strand identities and focus states must remain distinguishable in dark/light and reduced-motion modes. Test both themes and emulate reduced motion.

---

## File Map

- Modify `js/notes/notes-workspace.js`: workspace navigation composition, current-location context, desktop tree and mobile quick-switcher rendering/behaviour.
- Modify `css/notes.css`: semantic visual tokens, responsive composition, strand art layout, focus, reduced-motion and quick-switcher styling.
- Create `js/notes/notes-strand-visuals.js` only if a separate module fits the existing script-loading pattern; otherwise keep a small focused mapping in the workspace module. The mapping keys must be curriculum IDs, not display labels.
- Create local SVG assets under `assets/notes/strands/` only if the repository's existing asset conventions support them; otherwise inline the SVG markup in the focused renderer.
- Modify `tests/notes/notes-workspace.test.js`: navigation semantics, hierarchy, current page, recent history and quick-switcher behaviour.
- Modify `.github/scripts/responsive-ui-audit.cjs`: real browser workflow and screenshot capture for strand, topic, subtopic, lesson, reader and quick switcher across viewport profiles.
- Modify `docs/notes-learning-experience-direction.md` only after the new design is approved, to keep the handoff consistent.

## Task 1: Lock the visual foundations

**Files:**
- Modify: `css/notes.css`
- Test: `tests/notes/notes-workspace.test.js`

**Interfaces:**
- Consumes: existing Notes theme variables and workspace DOM classes.
- Produces: semantic visual tokens/classes for page title, contextual metadata, strand identity, selected destination, focus and separators.

- [ ] **Step 1: Write failing visual-contract tests** for semantic class hooks and absence of duplicate/legacy tab navigation.
- [ ] **Step 2: Run the focused Notes test** and confirm it fails for the missing contract.
- [ ] **Step 3: Add the minimal semantic token and class layer** to `css/notes.css`, mapping to existing theme variables; do not choose final palette values until existing theme values are inspected.
- [ ] **Step 4: Run the focused test and full Notes suite.**
- [ ] **Step 5: Commit** `style(notes): establish atlas navigation foundations`.

## Task 2: Build mathematical strand identities

**Files:**
- Modify or create: `js/notes/notes-workspace.js` / `js/notes/notes-strand-visuals.js`
- Modify: `css/notes.css`
- Test: `tests/notes/notes-workspace.test.js`

**Interfaces:**
- Consumes: canonical strand curriculum IDs and semantic tokens from Task 1.
- Produces: `getStrandVisual(strandId)` returning a stable visual descriptor (accessible label, accent token, illustration key); renderer uses it to produce an accurate visual.

- [ ] **Step 1: Write failing tests** that all four approved strand IDs resolve to distinct visual descriptors, unknown IDs use a neutral fallback, and visual names do not depend on display-label string matching.
- [ ] **Step 2: Run focused tests and verify expected failure.**
- [ ] **Step 3: Implement `getStrandVisual(strandId)`** using the actual curriculum IDs discovered in the existing data. Define purposeful visual descriptors: place-value/number-line model; equation balance; geometric construction/measurement; data chart/distribution.
- [ ] **Step 4: Add accessible SVG representations** with title/description for meaningful artwork; decorative SVG must be hidden from assistive technology. Do not use arbitrary Unicode glyphs as primary artwork.
- [ ] **Step 5: Run focused and full Notes tests; inspect SVG scaling at 320px and 390px.**
- [ ] **Step 6: Commit** `feat(notes): add meaningful mathematics strand identities`.

## Task 3: Redesign strand and curriculum destination compositions

**Files:**
- Modify: `js/notes/notes-workspace.js`
- Modify: `css/notes.css`
- Test: `tests/notes/notes-workspace.test.js`

**Interfaces:**
- Consumes: `getStrandVisual(strandId)`.
- Produces: level-aware renderers for class, subject, strand, topic and subtopic destinations; all navigation uses existing curriculum IDs and retained-page state.

- [ ] **Step 1: Write failing tests** for four strand destinations, concise title/context, correct navigation target IDs, and distinct grouping between topic groups and subtopic entries.
- [ ] **Step 2: Run focused tests and verify expected failure.**
- [ ] **Step 3: Implement level-aware composition**: class before subject; JHS 1 Mathematics only; four strand identities; compact topic/subtopic hierarchy; honest draft/ready status.
- [ ] **Step 4: Add long-label and narrow-viewport tests** ensuring names wrap and remain visible at 320px.
- [ ] **Step 5: Run focused and full Notes tests; inspect phone and desktop screenshots.**
- [ ] **Step 6: Commit** `feat(notes): refine curriculum destination layouts`.

## Task 4: Implement responsive navigation shell

**Files:**
- Modify: `js/notes/notes-workspace.js`
- Modify: `css/notes.css`
- Test: `tests/notes/notes-workspace.test.js`

**Interfaces:**
- Consumes: existing retained page state and curriculum parent relationships.
- Produces: desktop nested curriculum navigation; compact/mobile parent-aware location header; parent-aware Back and ancestor selection.

- [ ] **Step 1: Write failing tests** for Back following the true parent, ancestor selection, active page identification and absence of ARIA tab semantics for page destinations.
- [ ] **Step 2: Run tests and verify expected failure.**
- [ ] **Step 3: Implement desktop nested tree** using curriculum relationships and current active page; preserve main-content width.
- [ ] **Step 4: Implement compact mobile location header** with Back and current destination context; use content-driven responsive rules rather than shrinking the sidebar.
- [ ] **Step 5: Add tablet, desktop and phone tests** for 320/360/390/430, tablet portrait/landscape, 1280/1440 CSS-pixel widths.
- [ ] **Step 6: Run focused and full Notes tests; inspect screenshots.**
- [ ] **Step 7: Commit** `feat(notes): add responsive curriculum navigation`.

## Task 5: Replace Open Pages with the quick switcher

**Files:**
- Modify: `js/notes/notes-workspace.js`
- Modify: `css/notes.css`
- Test: `tests/notes/notes-workspace.test.js`

**Interfaces:**
- Consumes: current retained pages, curriculum ancestry, recent visit order.
- Produces: a modal quick switcher with current page, bounded recent destinations and collapsed ancestry; no duplicated or invented entries.

- [ ] **Step 1: Write failing tests** for current page prominence, recent list bounds, ancestry collapsed by default, duplicate suppression, empty/single/many page states, Escape close and focus restoration.
- [ ] **Step 2: Run tests and verify expected failure.**
- [ ] **Step 3: Implement the quick-switcher view model** from actual workspace state; keep ancestry distinct from recent history.
- [ ] **Step 4: Implement accessible dialog behaviour** with focus entry, Escape close, focus restoration, background scroll locking and internal scrolling. Use native `<dialog>` if compatible with the existing app shell; otherwise preserve equivalent semantics and focus management.
- [ ] **Step 5: Run focused and full Notes tests; verify keyboard-only and touch interaction.**
- [ ] **Step 6: Commit** `feat(notes): simplify open pages quick switcher`.

## Task 6: Motion, theme and accessibility refinement

**Files:**
- Modify: `css/notes.css`
- Modify: `js/notes/notes-workspace.js`
- Test: `tests/notes/notes-workspace.test.js`

**Interfaces:**
- Consumes: responsive shell and quick-switcher components from Tasks 4–5.
- Produces: reduced-motion-safe transitions, theme-correct strand visuals, visible focus and accessible names.

- [ ] **Step 1: Write failing tests** for theme semantic tokens, accessible names and dialog keyboard behaviour; add browser checks for reduced-motion.
- [ ] **Step 2: Run tests and verify expected failure.**
- [ ] **Step 3: Implement restrained state-change motion** and `prefers-reduced-motion: reduce` overrides. No decorative perpetual animation.
- [ ] **Step 4: Verify contrast, focus, SVG accessible labels and touch target sizes** in light and dark themes.
- [ ] **Step 5: Run focused and full Notes tests.**
- [ ] **Step 6: Commit** `a11y(notes): refine navigation accessibility and motion`.

## Task 7: Responsive browser audit and visual refinement

**Files:**
- Modify: `.github/scripts/responsive-ui-audit.cjs`
- Modify: tests only where audit exposes a real regression.

**Interfaces:**
- Consumes: final responsive navigation and quick-switcher UI.
- Produces: screenshots and explicit assertions for class, subject, strand, topic, subtopic, lesson, reader and quick-switcher states.

- [ ] **Step 1: Extend the browser audit** to capture all relevant screens at 320/360/390/430, tablet portrait/landscape and 1280/1440 widths, in light and dark themes.
- [ ] **Step 2: Run the audit** and capture actual screenshots; report browser-install/infrastructure failures separately.
- [ ] **Step 3: Inspect screenshots** for overflow, clipped labels, repetitive compositions, poor spacing, modal overlap and visual hierarchy.
- [ ] **Step 4: For every genuine defect, add a failing regression test first**, then fix and rerun the relevant tests.
- [ ] **Step 5: Run the complete Notes suite and full responsive audit.**
- [ ] **Step 6: Commit** `test(notes): audit atlas navigation across devices`.

## Execution boundaries

- Implement only after the user approves the design document and this plan.
- Use the existing feature branch; do not merge or deploy production.
- Test preview is allowed only after code is ready for visual QA. Because the test project shares the production Firebase backend, do not execute any data-writing workflow.
- Do not delete learner content, progress, bookmarks or annotations.
- Do not claim visual completion until the actual screenshots have been inspected.
