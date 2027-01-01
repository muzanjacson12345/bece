# BECE Hub Notes — Mathematics Atlas Navigation Design

**Status:** Proposed design for user review; no UI implementation authorised by this document alone.  
**Branch:** `feature/notes-learning-experience-implementation-2026-12-27`  
**Date:** 2026-12-27

## 1. Intent

Make Notes feel like a distinctive, inviting learning environment rather than a text-heavy curriculum directory. The existing hierarchy and learning content are valuable; the redesign changes how that hierarchy is presented and traversed, not what the curriculum means.

The user rejected three generic concepts (colourful tiles, a generic vertical trail, and a study-journal cover). Do not reproduce those concepts with superficial styling changes. The experience must derive its personality from mathematics itself: real representations, mathematical structure, carefully art-directed composition, and a clear sense of learning context.

## 2. Goals

- Reduce repetitive labels and reading required to find the next destination.
- Make curriculum levels visually distinct without obscuring their names or meaning.
- Give JHS 1 Mathematics a coherent visual identity, with each strand expressed through a mathematically meaningful visual motif.
- Preserve a desktop persistent curriculum sidebar while designing a genuinely different, mobile-first navigation model.
- Make the currently selected destination and its relationship to the curriculum obvious.
- Make page switching compact, useful, and distinct from curriculum ancestry.
- Preserve existing reader functionality, progress, bookmarks, annotations, offline support, and learner data.

## 3. Non-goals and anti-goals

- Do not invent completed subjects, lessons, or curriculum coverage.
- Do not turn navigation into a game map, generic dashboard, arbitrary icon grid, or decorative timeline.
- Do not rely on colour alone to distinguish strands.
- Do not make every item a card or repeat the full hierarchy as a flat list.
- Do not add a new UI framework or design-system dependency.
- Do not change Firebase data, production deployment, or unrelated app sections.
- Do not treat animation as decoration or use it to compensate for weak hierarchy.

## 4. Product constraints

Preserve the exact hierarchy:

**Class → Subject → Strand → Topic → Subtopic → Lesson → Part → Section → Activity.**

Class selection remains first. JHS 1, JHS 2 and JHS 3 remain the class levels. JHS 1 Mathematics is currently the only completed/visible subject. Keep all four JHS 1 Mathematics strands available as approved. Only genuinely ready curriculum content is actionable; the first Mathematics lesson remains a draft/review preview, not published content.

Preserve all existing curriculum identifiers and parent relationships. Do not migrate or rewrite learner progress. The test site shares the production Firebase backend, so visual QA must not perform writes.

## 5. Approaches considered

### A. Desktop sidebar at every viewport — rejected

A persistent sidebar is useful on wide screens, but shrinking it onto a phone makes content cramped and forces a desktop information architecture into a narrow viewport.

### B. Flat mobile list / tab strip — rejected

A long list of all ancestors or a horizontal strip of retained tabs creates label overload. It treats class, strand, lesson and section as equivalent peers, weakening information scent and making the current context difficult to scan.

### C. Mathematics Atlas: responsive, representation-led navigation — recommended

Use a persistent nested sidebar on wide desktop. On compact screens, use a compact location header, parent-aware Back action, concise visual destination summaries and a quick-switch sheet. Each curriculum level gets a composition appropriate to its role. Mathematical illustrations must be accurate and connected to the content, not arbitrary symbols. This approach preserves the user's approved desktop option B while respecting the mobile constraints.

## 6. Visual concept and art direction

### Overall character

Confident, editorial, warm, crafted, contemporary and academically credible. It should feel like a carefully designed learning instrument—not childish edtech, not a generic admin dashboard, and not a game interface.

### Visual language

- Use typography to create hierarchy: expressive page titles, compact contextual metadata, readable curriculum labels, and restrained supporting text.
- Use surfaces selectively. Distinguish a destination from supporting information without wrapping every item in a bordered card.
- Use a small semantic colour palette. Strand colours may provide recognition, but labels, shapes, patterns and diagrams must also distinguish them.
- Create a coherent SVG illustration family from mathematical representations: place-value structures and number lines for Number; balance/equation relationships for Algebra; geometric constructions and measurement for Geometry & Measurement; charts and data distributions for Handling Data.
- Illustrations must be mathematically accurate, legible at phone sizes, and accompanied by accessible text equivalents. Do not use an illustration if it adds no information.
- Avoid generic Unicode symbols as the primary artwork. Avoid gradients, blobs, circles and decorative geometry used only to fill empty space.
- Maintain both light and dark themes using semantic tokens rather than hard-coded one-off colours.

### Proposed semantic tokens

The implementation should map these to the existing Notes theme variables where possible, not create a competing palette:

- Canvas: app background and workspace background.
- Surface: primary content surface.
- Surface-raised: selected/active surface.
- Ink: primary text.
- Ink-muted: secondary context.
- Rule: subtle separators.
- Accent: one primary action colour.
- Strand-number, strand-algebra, strand-geometry, strand-data: restrained semantic strand accents.
- Focus: high-contrast keyboard focus ring.

Exact hex values are a design/implementation decision after inspecting the existing theme and screenshots. Do not invent a second theme system.

## 7. Screen-by-screen experience

### 7.1 Class selection

- Keep class before subject.
- Show the three class levels with a clear sense of curriculum progression.
- The cards should have distinct typographic hierarchy and compact curriculum context, not large paragraphs.
- Do not imply that every class has completed content.
- Preserve the approved rule that only completed subject content is presented as available.

### 7.2 Subject selection

- JHS 1 shows Mathematics as the only completed/visible subject.
- Mathematics should feel like a real subject destination with a concise identity and a purposeful preview of its four strands.
- Avoid an oversized hero banner that pushes useful navigation below the fold.
- Keep any curriculum status accurate and quiet.

### 7.3 Strand exploration

- Present four strands in a deliberate composition, not four identical coloured blocks.
- Each strand receives a mathematically meaningful illustration and concise title.
- Number may be visually prominent as the current ready content, but do not imply other strands are unavailable if the approved requirement says they remain browseable.
- The composition must adapt to phone widths without tiny text or page-level horizontal scrolling.

### 7.4 Topic and subtopic navigation

- Show the selected strand as persistent context without repeating the entire breadcrumb chain as a wall of text.
- Topic and subtopic pages should use compact parent context and a clear title.
- Distinguish topic groups from individual subtopics through spacing, typography and grouping, not merely different card colours.
- Keep incomplete or draft content status explicit.

### 7.5 Lesson entry

- Give the lesson a strong, readable title and a meaningful mathematical preview.
- Show part/section structure only when it helps the learner choose where to resume.
- Keep the lesson draft/review state visible and honest.
- Do not compress long-form lesson content into short snack-sized blocks.

### 7.6 Reader

- Preserve the existing reader's core functions: table of contents, adjustable text size, bookmarks, annotations, resume position, part progress, offline support and accessible touch controls.
- Keep lesson reading spacious and distraction-light.
- The reader's mathematical diagrams and worked examples must remain readable on phones.
- Follow the separate authoritative Mathematical Motion & Answer Animation Guidelines for solution reveals.

## 8. Responsive navigation behaviour

### Wide desktop

- Use a persistent nested curriculum sidebar.
- Sidebar shows the active curriculum path and relevant siblings, not an indiscriminate dump of all open pages.
- Main content remains spacious and independent of the sidebar.
- Ancestor breadcrumbs provide direct navigation to parent levels.
- Sidebar may collapse if the viewport or content width requires it; preserve the current destination context.

### Tablet / compact viewport

- Do not squeeze the desktop sidebar.
- Use the compact mobile navigation pattern until there is enough width for both navigation and useful content.
- Use content-driven breakpoints after inspecting actual layout needs, rather than assuming device names imply widths.

### Mobile

- No persistent desktop sidebar and no horizontal page-tab strip.
- Header shows one parent-aware Back action and a concise current location/title.
- The content area prioritises the destination itself.
- Open Pages launches a touch-friendly sheet for switching between retained pages.
- The sheet distinguishes: current page, a small set of recent destinations, and expandable curriculum ancestry. Do not flatten all ancestors into identical buttons.
- Page history is distinct from curriculum ancestry. Back follows the actual parent; switching pages selects an already-open destination; breadcrumbs select ancestors.
- On close, return focus to the trigger. Escape closes the sheet. Background scrolling is locked while modal and restored on close.

## 9. Open Pages / quick switcher

The current screenshot's failure is structural: every ancestor is rendered as a peer text item with similar weight and dimensions. Replace it with a quick-switcher hierarchy:

1. Current page: one clear, visually dominant destination with a short parent context.
2. Recently opened: a short, bounded list of recent destinations, each with a compact meaningful visual cue and level label.
3. Learning path: collapsed by default; expands to show the full ancestry in a compact breadcrumb-like structure, not oversized repeated cards.
4. Optional "All open pages" access only if retained pages become numerous; do not show duplicates between recent items and ancestry.

Do not invent recent history, lesson titles or progress. Use the actual retained page state. Empty and one-page states must be designed.

## 10. Motion and interaction

- Motion should communicate navigation, hierarchy changes, selection and continuity.
- Use restrained duration and easing; avoid springy, bouncy or continuous decorative motion.
- Prefer subtle shared transitions between related pages where the existing architecture supports them without compromising performance.
- Respect `prefers-reduced-motion`; the same information and state changes must remain clear without animation.
- Keep keyboard focus visible. Modal sheet must support Escape, sensible focus entry, focus containment where appropriate, and focus restoration.
- Use semantic landmarks and ordinary links/buttons for page navigation. Do not misrepresent destinations as ARIA tabs.

## 11. Accessibility and responsive quality

- Use semantic headings and navigation landmarks.
- SVG artwork must expose an accessible title/description when meaningful; decorative SVG must be hidden from assistive technology.
- Colour must never be the only status or strand indicator.
- Ensure touch targets are comfortably usable and separated.
- Maintain readable text contrast in light and dark themes.
- No page-level horizontal overflow at supported viewport widths.
- Avoid fixed heights that clip text at larger text settings.
- Dialog content scrolls internally while its header/actions remain usable.
- Preserve visible focus and logical keyboard order.

## 12. Technical direction

- Continue with the existing vanilla JavaScript and CSS architecture.
- Reuse existing Notes navigation state and curriculum identifiers; do not introduce a second source of truth.
- Prefer small reusable render helpers/components for: location header, strand visual, curriculum destination, desktop tree, mobile quick switcher and breadcrumb.
- Keep data separate from presentation. Strand identity tokens and illustration references should be mapped from existing curriculum IDs, not inferred from display strings.
- Use inline SVG or local static SVG assets for the math illustrations; no external network dependency at runtime.
- Avoid a new UI framework or animation library.
- Keep the existing offline model intact.

## 13. Verification and acceptance criteria

### Functional
- Class → Subject → Strand → Topic → Subtopic → Lesson → Part → Section → Activity order remains intact.
- Parent-aware Back, ancestor navigation, page switching and retained pages work correctly.
- History and curriculum ancestry are not conflated.
- Draft content remains a draft.
- Existing progress, bookmarks, annotations, font preferences, resume state and offline behaviour are preserved.
- No Firebase writes are needed for visual QA.

### Visual
- Phone: 320, 360, 390 and 430 CSS-pixel widths.
- Tablet: portrait and landscape.
- Desktop: 1280 and 1440 widths.
- Inspect class, subject, strand, topic, subtopic, lesson and reader states in light and dark themes.
- Check long labels, empty states, no recent pages, many retained pages and expanded ancestry.
- Verify no clipping, overlap, horizontal overflow, or repetitive wall-of-text presentation.

### Automated
- Add/adjust regression tests before implementation (TDD).
- Test route hierarchy, selected destination, Back, breadcrumb selection, quick-switcher grouping, focus restoration and Escape handling.
- Run the complete Notes suite after each logical task.
- Run Playwright across representative phone/tablet/desktop profiles and inspect actual screenshots; do not rely only on DOM assertions.
- Record any browser-install or infrastructure failures separately from application failures.

## 14. Risks and mitigations

- **Risk:** Strand illustrations become decorative. **Mitigation:** require each visual to represent a real mathematical relationship and review it for accuracy.
- **Risk:** The new art direction becomes too colourful or childish. **Mitigation:** restrained palette, strong typography, meaningful geometry, and no arbitrary game-like motifs.
- **Risk:** Desktop navigation leaks into mobile. **Mitigation:** separate responsive compositions and test narrow widths first.
- **Risk:** Quick switcher becomes another long list. **Mitigation:** bounded recent list, collapsed ancestry, no duplicate destinations.
- **Risk:** Existing reader/progress behaviour is broken during navigation refactor. **Mitigation:** preserve IDs/state, regression tests and non-destructive test strategy.
- **Risk:** Test preview changes learner data because it shares Firebase. **Mitigation:** do not execute data-writing flows or destructive tests.

## 15. References and technical basis

- MDN, Responsive design: https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Responsive_Design
- MDN, Mobile-first CSS guidance and responsive Grid examples: https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Mobile-first
- MDN, HTML dialog element and keyboard behaviour: https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog
- MDN, SVG in HTML and accessible title/description: https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_in_HTML
- MDN, prefers-reduced-motion: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- Playwright, device emulation: https://playwright.dev/docs/emulation
- Playwright, visual comparisons: https://playwright.dev/docs/test-snapshots
- Education Endowment Foundation, Improving Mathematics in Key Stages 2 and 3: https://educationendowmentfoundation.org.uk/education-evidence/guidance-reports/maths-ks-2-3

Context7 documentation was consulted for mobile-first CSS Grid layouts, semantic navigation, accessible SVG, native dialog keyboard behaviour, reduced-motion handling, Playwright device emulation and screenshot comparisons. These references inform implementation technique; they do not substitute for educational evidence or user visual review.
